import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { worksOf } from "@/data/portfolio";
import { COVER_IMAGES, deskAt, DESKS, hasCover } from "@/game/world/floors/lab/covers";
import {
  CLIP,
  CLIP_MEDIA,
  clock,
  correction,
  cropWindow,
  cutMoment,
  FIRST_RANGE,
  INTERVIEW,
  Latest,
  mouthAt,
  mouthTrack,
  moveEnd,
  moveStart,
  moveWindow,
  NO_TASK,
  openingExperiment,
  ROUTE,
  ROUTE_SECONDS,
  ROUTE_TIMING,
  routeAt,
  spokenSeconds,
  STEP_REST,
  stepExperiment,
  task,
  windowUnder,
  type Range,
  type Task,
} from "@/game/world/floors/lab/experiments";
import { galleryPieces, panelHead } from "@/game/world/floors/lab/galleryWords";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { FIRST_EXPERIMENT, useInteraction } from "@/store/interaction";

const pieces = worksOf("lab");
const slugs = pieces.map((piece) => piece.slug);

describe("choosing among the six", () => {
  it("shows them in the catalogue's order: voice, office, face, black hole, film, cut", () => {
    expect(slugs).toEqual(["llm-interview-academy", "my-company-ai", "rick-clone", "buraco-negro", "vorcaro-film", "milclip"]);
  });

  it("goes to the next and the one before, round again at the ends", () => {
    expect(stepExperiment(0, 1, 6)).toBe(1);
    expect(stepExperiment(5, 1, 6)).toBe(0);
    expect(stepExperiment(0, -1, 6)).toBe(5);
    expect(stepExperiment(3, -1, 6)).toBe(2);
    // Thirty quick steps one way and thirty back end where they began.
    let at = 2;
    for (let step = 0; step < 30; step += 1) at = stepExperiment(at, 1, 6);
    for (let step = 0; step < 30; step += 1) at = stepExperiment(at, -1, 6);
    expect(at).toBe(2);
    expect(stepExperiment(4, 1, 0)).toBe(0);
  });

  it("opens on the one asked for, else the visit's last, else My Company AI", () => {
    expect(openingExperiment(slugs, "milclip", "rick-clone", "my-company-ai")).toBe("milclip");
    expect(openingExperiment(slugs, null, "rick-clone", "my-company-ai")).toBe("rick-clone");
    expect(openingExperiment(slugs, null, null, "my-company-ai")).toBe("my-company-ai");
    // One the Lab does not have is passed over; a catalogue without the start opens on its first.
    expect(openingExperiment(slugs, "nobody", "rick-clone", "my-company-ai")).toBe("rick-clone");
    expect(openingExperiment(slugs, "nobody", "gone", "my-company-ai")).toBe("my-company-ai");
    expect(openingExperiment(["a", "b"], null, null, "my-company-ai")).toBe("a");
    expect(openingExperiment([], null, null, "my-company-ai")).toBe("");
    expect(FIRST_EXPERIMENT).toBe("my-company-ai");
  });

  it("keeps the choice through thirty quick changes, three ways out and back, and how-it-was-built", () => {
    const store = useInteraction.getState();
    const gallery = { id: "showcase:lab", place: "lab", kind: "showcase", position: [0, 0, 0], radius: 1, index: 0 } as const;
    for (let visit = 0; visit < 3; visit += 1) {
      store.use(gallery);
      let at = slugs.indexOf(useInteraction.getState().experiment);
      for (let change = 0; change < 30; change += 1) {
        at = stepExperiment(at, change % 7 === 3 ? -1 : 1, slugs.length);
        useInteraction.getState().chooseExperiment(slugs[at]!, "bench");
        expect(useInteraction.getState().experiment).toBe(slugs[at]);
      }
      // How it was built is over the experiment, not in its place: closing it leaves the choice.
      useInteraction.getState().setSheet(true);
      expect(useInteraction.getState().experiment).toBe(slugs[at]);
      useInteraction.getState().setSheet(false);
      expect(useInteraction.getState().experiment).toBe(slugs[at]);
      useInteraction.getState().close();
      expect(useInteraction.getState().panel).toBeNull();
      expect(useInteraction.getState().experiment).toBe(slugs[at]);
    }
    // The black hole, left for the pit and come back to, is still the one chosen.
    store.chooseExperiment("buraco-negro", "bench");
    store.use(gallery);
    useInteraction.getState().pulseExperiment();
    useInteraction.getState().close();
    useInteraction.getState().use(gallery);
    expect(useInteraction.getState().experiment).toBe("buraco-negro");
    useInteraction.getState().close();
    store.chooseExperiment(FIRST_EXPERIMENT, "bench");
  });

  it("tells the last thing begun from the ones before it: what comes late for something left is dropped", () => {
    const latest = new Latest();
    const first = latest.begin();
    expect(latest.current(first)).toBe(true);
    // Another was begun while the first was still on its way.
    const second = latest.begin();
    expect(latest.current(first)).toBe(false);
    expect(latest.current(second)).toBe(true);
    // The experiment was left: nothing begun so far is anybody's.
    latest.cancel();
    expect(latest.current(second)).toBe(false);
    const third = latest.begin();
    expect(latest.current(third)).toBe(true);
    expect(new Set([first, second, third]).size).toBe(3);
  });
});

describe("what the panel says of each", () => {
  it("has every experiment of the Lab in every language: a name, a line, one action, and how it was built", () => {
    for (const locale of LOCALES) {
      const { showcase, walls } = DICTIONARIES[locale];
      expect(Object.keys(showcase.pieces).sort()).toEqual([...slugs].sort());
      const painted = galleryPieces(pieces, showcase, walls.experiment, locale);
      expect(painted.map((piece) => piece.slug)).toEqual(slugs);
      painted.forEach((piece, index) => {
        expect(piece.label, `${locale}/${piece.slug}`).toContain(`0${index + 1} / 06`);
        expect(piece.title.length, `${locale}/${piece.slug}`).toBeGreaterThan(3);
        // Short: a name, not a description.
        expect(piece.title.length, `${locale}/${piece.slug}`).toBeLessThan(26);
        expect(piece.line.length, `${locale}/${piece.slug}`).toBeGreaterThan(8);
        expect(piece.action.length, `${locale}/${piece.slug}`).toBeGreaterThan(3);
        expect(piece.how).toBe(showcase.how);
        const own = showcase.pieces[piece.slug]!;
        for (const text of [own.says, own.challenge, own.decision, own.honest]) expect(text.trim().length, `${locale}/${piece.slug}`).toBeGreaterThan(12);
      });
      // The names are the same in every language; only the film has a second line.
      expect(painted.filter((piece) => piece.subtitle).map((piece) => piece.slug)).toEqual(["vorcaro-film"]);
      expect(showcase.how.length).toBeGreaterThan(8);
    }
  });

  it("asks the Academy's question in English whatever the language, with the sample under it", () => {
    for (const locale of LOCALES) {
      const { showcase, walls } = DICTIONARIES[locale];
      const head = panelHead(pieces[0]!, 0, pieces.length, showcase, walls.experiment, locale);
      expect(head.title).toBe("Tell me about yourself.");
      expect(head.line).toBe("“I am developer from Brazil.”");
      expect(head.label).toContain("LLM Interview Academy");
      // What is said of the correction is in the visitor's language, and names the word.
      expect(showcase.academy.added("a")).toContain("a");
      expect(showcase.academy.explain).toContain("a developer");
      expect(showcase.academy.sample.length).toBeGreaterThan(3);
    }
  });

  it("writes a piece the dictionary does not know from the catalogue itself", () => {
    const { showcase, walls } = DICTIONARIES.pt;
    const head = panelHead({ slug: "new-thing", title: "New Thing", tagline: { pt: "Uma coisa nova.", en: "A new thing.", es: "Una cosa nueva." } }, 6, 7, showcase, walls.experiment, "pt");
    expect(head.title).toBe("New Thing");
    expect(head.line).toBe("Uma coisa nova.");
    expect(head.label).toContain("07 / 07");
  });

  it("says plainly what is simulated, in every language, and never claims a file or a recording", () => {
    for (const locale of LOCALES) {
      const { showcase } = DICTIONARIES[locale];
      expect(showcase.company.label.length).toBeGreaterThan(5);
      expect(showcase.company.nothing.length).toBeGreaterThan(5);
      expect(showcase.clone.label.length).toBeGreaterThan(5);
      expect(showcase.clone.note.length).toBeGreaterThan(10);
      expect(showcase.clip.preview.length).toBeGreaterThan(10);
      expect(showcase.clip.credit).toContain("Big Buck Bunny");
      expect(showcase.clip.credit).toContain("CC BY 3.0");
      expect(showcase.film.note.length).toBeGreaterThan(10);
      expect(showcase.newTab.length).toBeGreaterThan(5);
      // The four posts of the office, each with its name and what it does.
      for (const role of ROUTE) {
        expect(showcase.company.roles[role].length).toBeGreaterThan(3);
        expect(showcase.company.doing[role].length).toBeGreaterThan(5);
      }
      // Two questions for the clone, each answered in steps that are said.
      expect(showcase.clone.questions).toHaveLength(2);
      for (const question of showcase.clone.questions) {
        expect(question.ask.trim().endsWith("?")).toBe(true);
        expect(question.steps.length).toBeGreaterThanOrEqual(3);
        for (const step of question.steps) {
          expect(step.name.length).toBeGreaterThan(2);
          expect(step.says.length).toBeGreaterThan(10);
        }
      }
    }
  });

  it("uses no dash as punctuation in the Portuguese copy", () => {
    const texts: string[] = [];
    const gather = (value: unknown): void => {
      if (typeof value === "string") texts.push(value);
      else if (typeof value === "function") texts.push(String((value as (...args: string[]) => unknown)("1", "2")));
      else if (Array.isArray(value)) value.forEach(gather);
      else if (value && typeof value === "object") Object.values(value).forEach(gather);
    };
    gather(DICTIONARIES.pt.showcase);
    expect(texts.length).toBeGreaterThan(60);
    for (const text of texts) expect(text, text).not.toMatch(/[—–]/);
  });

  it("has a picture made for each: drawn from nothing, or from a file that is in the site", () => {
    for (const slug of slugs) expect(hasCover(slug), slug).toBe(true);
    const root = join(process.cwd(), "public");
    const files = [...Object.values(COVER_IMAGES), CLIP_MEDIA.film, CLIP_MEDIA.strip];
    for (const file of files) expect(existsSync(join(root, file)), file).toBe(true);
    // None is at an address the site sends elsewhere (the earlier site's pages: next.config.ts).
    const earlier = /const EARLIER_PAGES = \[([^\]]*)\]/.exec(readFileSync(join(process.cwd(), "next.config.ts"), "utf8"));
    expect(earlier).not.toBeNull();
    const sent = [...earlier![1]!.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
    expect(sent.length).toBeGreaterThan(0);
    for (const file of files) expect(sent, file).not.toContain(file.split("/")[1]);
    // The captures that showed an interrupted service, a private screen or a whole page are no experiment's picture.
    for (const slug of ["rick-clone", "my-company-ai", "llm-interview-academy", "milclip"]) {
      expect(COVER_IMAGES[slug] ?? "", slug).not.toContain("/portfolio/");
    }
  });
});

describe("My Company AI: a request crossing the office", () => {
  it("has a desk for each post, in the request's order, each inside the office's picture", () => {
    expect(DESKS.map((desk) => desk.role)).toEqual([...ROUTE]);
    const places = ROUTE.map((_, index) => deskAt(index));
    for (const at of places) {
      expect(at.u).toBeGreaterThan(0.05);
      expect(at.u).toBeLessThan(0.95);
      expect(at.v).toBeGreaterThan(0.05);
      expect(at.v).toBeLessThan(0.95);
    }
    // No two labels on top of one another.
    for (let a = 0; a < places.length; a += 1) for (let b = a + 1; b < places.length; b += 1) expect(Math.hypot(places[a]!.u - places[b]!.u, (places[a]!.v - places[b]!.v) * 0.5)).toBeGreaterThan(0.1);
  });

  it("stays at each desk, then travels to the next, and is handed in at the last", () => {
    expect(routeAt(0)).toEqual({ lit: 0, done: 0, envelope: 0, delivered: false });
    expect(routeAt(-3)).toEqual({ lit: 0, done: 0, envelope: 0, delivered: false });
    expect(routeAt(Number.NaN)).toEqual({ lit: 0, done: 0, envelope: 0, delivered: false });
    const leg = ROUTE_TIMING.stay + ROUTE_TIMING.hop;
    ROUTE.forEach((_, desk) => {
      // At the desk: it works, the request is on it, and the ones before have done their part.
      const at = routeAt(desk * leg + ROUTE_TIMING.stay / 2);
      expect(at).toEqual({ lit: desk, done: desk, envelope: desk, delivered: false });
      if (desk === ROUTE.length - 1) return;
      // On the way to the next: nobody works, this one has done its part, the request is between the two.
      const between = routeAt(desk * leg + ROUTE_TIMING.stay + ROUTE_TIMING.hop / 2);
      expect(between.lit).toBe(-1);
      expect(between.done).toBe(desk + 1);
      expect(between.envelope).toBeCloseTo(desk + 0.5, 6);
      expect(between.delivered).toBe(false);
    });
    expect(routeAt(ROUTE_SECONDS)).toEqual({ lit: -1, done: ROUTE.length, envelope: ROUTE.length - 1, delivered: true });
    expect(routeAt(ROUTE_SECONDS + 60)).toEqual({ lit: -1, done: ROUTE.length, envelope: ROUTE.length - 1, delivered: true });
    // Short enough to be watched to its end, long enough for each label to be read.
    expect(ROUTE_SECONDS).toBeGreaterThan(5);
    expect(ROUTE_SECONDS).toBeLessThan(10);
    expect(ROUTE_TIMING.stay).toBeGreaterThanOrEqual(1);
  });

  it("never goes back: the request moves on, the desks done only grow, each desk is lit once and in order", () => {
    let before = routeAt(0);
    const lit: number[] = [];
    for (let time = 0; time <= ROUTE_SECONDS + 0.5; time += 1 / 60) {
      const now = routeAt(time);
      expect(now.envelope).toBeGreaterThanOrEqual(before.envelope - 1e-9);
      expect(now.done).toBeGreaterThanOrEqual(before.done);
      expect(now.envelope).toBeLessThanOrEqual(ROUTE.length - 1);
      if (now.lit >= 0 && lit[lit.length - 1] !== now.lit) lit.push(now.lit);
      before = now;
    }
    expect(lit).toEqual([0, 1, 2, 3]);
    expect(before.delivered).toBe(true);
  });

  it("sends one request for each press: a press while one is on its way does nothing", () => {
    let now: Task = NO_TASK;
    expect(task(now, "arrive")).toBe(now);
    expect(task(now, "revise")).toBe(now);
    expect(task(now, "repeat")).toBe(now);
    expect(task(now, "stop")).toBe(now);
    now = task(now, "send");
    expect(now).toEqual({ phase: "running", sent: 1 });
    // Pressed again, and again: still the one request.
    expect(task(now, "send")).toBe(now);
    expect(task(now, "repeat")).toBe(now);
    expect(task(now, "revise")).toBe(now);
    now = task(now, "arrive");
    expect(now).toEqual({ phase: "delivered", sent: 1 });
    expect(task(now, "arrive")).toBe(now);
    expect(task(now, "send")).toBe(now);
    // Reviewed once it has been handed in; repeated from there, or from before the review.
    const revised = task(now, "revise");
    expect(revised).toEqual({ phase: "revised", sent: 1 });
    expect(task(revised, "revise")).toBe(revised);
    expect(task(revised, "repeat")).toEqual({ phase: "running", sent: 2 });
    expect(task(now, "repeat")).toEqual({ phase: "running", sent: 2 });
    // Another experiment is chosen: it stops, with nothing on its way.
    expect(task(task(revised, "repeat"), "stop")).toEqual({ phase: "idle", sent: 2 });
  });
});

describe("LLM Interview Academy: what a correction adds", () => {
  it("puts the article in, and marks it and nothing else", () => {
    const words = correction(INTERVIEW.sample, INTERVIEW.corrected);
    expect(words.map((word) => word.text).join(" ")).toBe("I am a developer from Brazil.");
    expect(words.filter((word) => word.added)).toEqual([{ text: "a", added: true }]);
    expect(words.findIndex((word) => word.added)).toBe(2);
    expect(INTERVIEW.question).toBe("Tell me about yourself.");
    // The sample is one word short of the corrected answer, and otherwise the same.
    expect(INTERVIEW.sample).toBe("I am developer from Brazil.");
  });

  it("marks nothing in a sentence that was right, and every added word in one that was not", () => {
    expect(correction("I am a developer.", "I am a developer.").every((word) => !word.added)).toBe(true);
    expect(correction("She work in team", "She works in a team").map((word) => [word.text, word.added])).toEqual([
      ["She", false],
      ["works", true],
      ["in", false],
      ["a", true],
      ["team", false],
    ]);
    // A word the sample had too many of is passed over, not shown.
    expect(correction("I am am developer", "I am a developer").map((word) => [word.text, word.added])).toEqual([
      ["I", false],
      ["am", false],
      ["a", true],
      ["developer", false],
    ]);
    expect(correction("", "Hello there").every((word) => word.added)).toBe(true);
    expect(correction("Hello", "")).toEqual([]);
  });
});

describe("Rick Clone: a mouth moved by what is said", () => {
  it("opens for vowels, shuts for m, b and p, and is shut before and after", () => {
    const track = mouthTrack("mama");
    expect(track[0]).toEqual({ at: 0, open: 0, wide: 0 });
    expect(track[track.length - 1]!.open).toBe(0);
    expect(track.map((key) => key.open)).toEqual([0, 0, 0.95, 0, 0.95, 0]);
    expect(mouthAt(track, -1)).toEqual({ open: 0, wide: 0 });
    expect(mouthAt(track, 0)).toEqual({ open: 0, wide: 0 });
    expect(mouthAt(track, spokenSeconds(track) + 1)).toEqual({ open: 0, wide: 0 });
    // At the moment of the "a" it is wide open; half way there, half open.
    expect(mouthAt(track, track[2]!.at).open).toBeCloseTo(0.95, 6);
    expect(mouthAt(track, (track[1]!.at + track[2]!.at) / 2).open).toBeCloseTo(0.475, 6);
    // Rounded for "o" and "u", spread for "i" and "e".
    expect(mouthTrack("o")[1]!.wide).toBeLessThan(0);
    expect(mouthTrack("u")[1]!.wide).toBeLessThan(0);
    expect(mouthTrack("i")[1]!.wide).toBeGreaterThan(0.5);
    expect(mouthAt([], 1)).toEqual({ open: 0, wide: 0 });
  });

  it("reads the same sentence the same way every time, accents as their letters, time always going on", () => {
    expect(mouthTrack("Olá, é assim.")).toEqual(mouthTrack("Olá, é assim."));
    expect(mouthTrack("é").map((key) => key.open)).toEqual(mouthTrack("e").map((key) => key.open));
    const track = mouthTrack("A pergunta é falada ao microfone.");
    for (let index = 1; index < track.length; index += 1) expect(track[index]!.at).toBeGreaterThan(track[index - 1]!.at);
    // It closes between words.
    expect(track.filter((key) => key.open === 0 && key.wide === 0).length).toBeGreaterThan(4);
    for (const key of track) {
      expect(key.open).toBeGreaterThanOrEqual(0);
      expect(key.open).toBeLessThanOrEqual(1);
      expect(Math.abs(key.wide)).toBeLessThanOrEqual(1);
    }
    // Nothing to say: a mouth that stays shut, for a moment.
    expect(mouthTrack("").every((key) => key.open === 0)).toBe(true);
    expect(mouthTrack("... 123").every((key) => key.open === 0)).toBe(true);
  });

  it("says every step of both answers in every language in a time that can be followed", () => {
    for (const locale of LOCALES) {
      for (const question of DICTIONARIES[locale].showcase.clone.questions) {
        let whole = 0;
        for (const step of question.steps) {
          const seconds = spokenSeconds(mouthTrack(step.says));
          expect(seconds, `${locale}: ${step.says}`).toBeGreaterThan(1.2);
          expect(seconds, `${locale}: ${step.says}`).toBeLessThan(6);
          whole += seconds + STEP_REST;
        }
        expect(whole, `${locale}: ${question.ask}`).toBeLessThan(26);
      }
    }
  });
});

describe("MilClip: a cut marked out of a wide film", () => {
  it("opens on a cut inside the film, longer than the shortest", () => {
    expect(FIRST_RANGE.start).toBeGreaterThanOrEqual(0);
    expect(FIRST_RANGE.end).toBeLessThanOrEqual(CLIP.seconds);
    expect(FIRST_RANGE.end - FIRST_RANGE.start).toBeGreaterThanOrEqual(CLIP.shortest);
    expect(CLIP.nudge).toBeLessThan(CLIP.shortest);
  });

  it("keeps the start before the end, however the two marks are moved", () => {
    // The start cannot pass the end, nor leave the film.
    expect(moveStart(FIRST_RANGE, 10.5)).toEqual({ start: FIRST_RANGE.end - CLIP.shortest, end: FIRST_RANGE.end });
    expect(moveStart(FIRST_RANGE, 99)).toEqual({ start: FIRST_RANGE.end - CLIP.shortest, end: FIRST_RANGE.end });
    expect(moveStart(FIRST_RANGE, -4)).toEqual({ start: 0, end: FIRST_RANGE.end });
    expect(moveStart(FIRST_RANGE, 6.5)).toEqual({ start: 6.5, end: FIRST_RANGE.end });
    // Nor the end the start, nor the film's last second.
    expect(moveEnd(FIRST_RANGE, 5.5)).toEqual({ start: FIRST_RANGE.start, end: FIRST_RANGE.start + CLIP.shortest });
    expect(moveEnd(FIRST_RANGE, -9)).toEqual({ start: FIRST_RANGE.start, end: FIRST_RANGE.start + CLIP.shortest });
    expect(moveEnd(FIRST_RANGE, 99)).toEqual({ start: FIRST_RANGE.start, end: CLIP.seconds });
    // Something that is not a moment moves nothing.
    expect(moveStart(FIRST_RANGE, Number.NaN)).toEqual(FIRST_RANGE);
    expect(moveEnd(FIRST_RANGE, Number.NaN)).toEqual(FIRST_RANGE);
    // A few hundred moves of either mark, anywhere: always a cut of the film, never shorter than the shortest.
    let range: Range = FIRST_RANGE;
    let seed = 7;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return (seed / 2147483648) * (CLIP.seconds + 8) - 4;
    };
    for (let move = 0; move < 400; move += 1) {
      range = move % 2 === 0 ? moveStart(range, next()) : moveEnd(range, next());
      expect(range.start).toBeGreaterThanOrEqual(0);
      expect(range.end).toBeLessThanOrEqual(CLIP.seconds);
      expect(range.end - range.start).toBeGreaterThanOrEqual(CLIP.shortest - 1e-9);
    }
    // With the arrows: a nudge at a time, to the bound and no further.
    range = FIRST_RANGE;
    for (let press = 0; press < 40; press += 1) range = moveStart(range, range.start + CLIP.nudge);
    expect(range).toEqual({ start: FIRST_RANGE.end - CLIP.shortest, end: FIRST_RANGE.end });
    for (let press = 0; press < 40; press += 1) range = moveEnd(range, range.end + CLIP.nudge);
    expect(range.end).toBe(CLIP.seconds);
  });

  it("takes a 9:16 window of the wide picture, kept on it, with its middle under the pointer", () => {
    const window = cropWindow(640, 360, 0.5);
    expect(window.width).toBeCloseTo(202.5, 6);
    expect(window.x).toBeCloseTo((640 - 202.5) / 2, 6);
    expect(window.width / 360).toBeCloseTo(9 / 16, 9);
    expect(cropWindow(640, 360, 0).x).toBe(0);
    expect(cropWindow(640, 360, 1).x + cropWindow(640, 360, 1).width).toBeCloseTo(640, 6);
    // Asked for off the picture, it stays on it.
    expect(cropWindow(640, 360, -2).x).toBe(0);
    expect(cropWindow(640, 360, 7).x).toBeCloseTo(640 - 202.5, 6);
    expect(cropWindow(640, 360, Number.NaN).x).toBeCloseTo((640 - 202.5) / 2, 6);
    // A picture already narrower than 9:16 is taken whole.
    expect(cropWindow(100, 360, 0.3)).toEqual({ x: 0, width: 100 });
    // The pointer over the window's middle puts the window where it is; at the picture's ends, at its ends.
    for (const at of [0, 0.2, 0.5, 0.83, 1]) {
      const where = cropWindow(640, 360, at);
      expect(windowUnder((where.x + where.width / 2) / 640, 640, 360)).toBeCloseTo(at, 6);
    }
    expect(windowUnder(0, 640, 360)).toBe(0);
    expect(windowUnder(1, 640, 360)).toBe(1);
    expect(windowUnder(0.4, 100, 360)).toBe(0.5);
    // With the arrows: a step at a time, and no further than the picture.
    expect(moveWindow(0.6, 0.05)).toBeCloseTo(0.65, 9);
    expect(moveWindow(0.98, 0.05)).toBe(1);
    expect(moveWindow(0.02, -0.05)).toBe(0);
    expect(moveWindow(Number.NaN, 0)).toBe(0.5);
  });

  it("plays the cut alone: from its start, to its end and no further", () => {
    const range: Range = { start: 5, end: 11 };
    expect(cutMoment(range, 2)).toEqual({ time: 5, over: false });
    expect(cutMoment(range, Number.NaN)).toEqual({ time: 5, over: false });
    expect(cutMoment(range, 5)).toEqual({ time: 5, over: false });
    expect(cutMoment(range, 8.25)).toEqual({ time: 8.25, over: false });
    expect(cutMoment(range, 10.99)).toEqual({ time: 10.99, over: false });
    expect(cutMoment(range, 11)).toEqual({ time: 11, over: true });
    expect(cutMoment(range, 13.9)).toEqual({ time: 11, over: true });
  });

  it("writes a moment as minutes, seconds and a tenth", () => {
    expect(clock(0)).toBe("0:00.0");
    expect(clock(7.5)).toBe("0:07.5");
    expect(clock(11)).toBe("0:11.0");
    expect(clock(59.96)).toBe("1:00.0");
    expect(clock(75.2)).toBe("1:15.2");
    expect(clock(-3)).toBe("0:00.0");
    expect(clock(Number.NaN)).toBe("0:00.0");
  });
});
