import { beforeEach, describe, expect, it } from "vitest";
import { CATEGORIES, categoryById, WALL_PICKS } from "@/data/categories";
import { CLIPS, clipBySlug, FILM_SECTIONS, FILMS, walkBySlug, WALKS } from "@/data/portfolio";
import { another, editionOf, recommend, stepsShown } from "@/data/recommend";
import { interactableById, withinReach } from "@/game/interaction/interactables";
import { Crew, forgetGreetings } from "@/game/staff/crew";
import { talkView } from "@/game/staff/talkView";
import { filmClock } from "@/game/world/floors/film";
import { FORWARD, rowOf, rowWith } from "@/game/world/floors/studio/Archive";
import { HANDOFF, LINGER, StudioConduct, TURNS, type ConductSenses } from "@/game/world/floors/studio/conduct";
import { stretchOf, TEST } from "@/game/world/floors/studio/hearing";
import { walkLink } from "@/game/world/floors/studio/link";
import { ARCHIVE, ARCHIVE_TABS, CHAIRS, MEDIA, MEDIA_ARRIVAL, onStrip, sees, SET_DOOR, STRIP, STUDIO } from "@/game/world/floors/studio/plan";
import { inSetPicture, setView, shotView, takesIn } from "@/game/world/floors/studio/views";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { useCrew } from "@/store/crew";
import { useInteraction, watching } from "@/store/interaction";
import { useSettings } from "@/store/settings";

const crew = () => useCrew.getState();
const interaction = () => useInteraction.getState();

beforeEach(() => {
  interaction().reset();
  useInteraction.setState({ walk: WALKS[0]!.slug });
  crew().leave();
  useCrew.setState({ quiet: false, met: false, offered: [] });
  useSettings.setState({ sound: true });
  Object.assign(filmClock, { slug: null, time: 0, duration: 0, seek: null, loop: null, mute: false });
  Object.assign(walkLink, { slug: WALKS[0]!.slug, source: "rest", progress: 0, start: null, hand: null });
  forgetGreetings();
});

describe("what is put forward comes from the catalogue", () => {
  it("keeps the film on the strip when it is of the kind asked for, else one that can be walked through, never the one just seen", () => {
    for (const id of FILM_SECTIONS) {
      const film = recommend(id, "")!;
      expect(film.section, id).toBe(id);
      expect(film.video, id).toBeTruthy();
      expect(walkBySlug(film.slug), id).toBeDefined();
      expect(recommend(id, film.slug)!.slug).toBe(film.slug);
      const other = recommend(id, film.slug, film.slug);
      if (other) expect(other.slug).not.toBe(film.slug);
    }
    // Kavita Drones on the strip stays on it when a commercial is asked for.
    expect(recommend("comercial", "kavita-comercial")!.slug).toBe("kavita-comercial");
  });

  it("goes from one to the next of the same kind, round again, always one with a file", () => {
    for (const category of CATEGORIES) {
      let slug = category.wall[0]!.slug;
      const seen = new Set<string>();
      for (let step = 0; step < category.wall.length; step += 1) {
        seen.add(slug);
        const next = another(slug)!;
        expect(next.section, slug).toBe(category.id);
        expect(next.slug).not.toBe(slug);
        slug = next.slug;
      }
      expect(seen.size, category.id).toBe(WALL_PICKS[category.id].filter((item) => clipBySlug(item)?.image).length);
    }
    expect(another("no-such-film")).toBeNull();
  });

  it("says how a film was edited only of the ones looked at, and lights only the steps there is something of", () => {
    for (const walk of WALKS) {
      expect(editionOf(walk.slug)).toEqual({ from: walk.from, to: walk.to, cuts: walk.cuts, sound: walk.clip.sound });
      const names = stepsShown(walk.slug).map((index) => FILMS.skill.flow[index]!.en);
      expect(names).toEqual(walk.clip.sound ? ["Editing", "Audio"] : ["Editing"]);
    }
    const other = CLIPS.find((clip) => !walkBySlug(clip.slug))!;
    expect(editionOf(other.slug)).toBeNull();
    expect(stepsShown(other.slug)).toEqual([]);
  });

  it("offers the difference of a sound only where there is one to hear, inside the film", () => {
    const terral = clipBySlug("terral-filme")!;
    expect(terral.sound).toBe(false);
    expect(stretchOf(terral, 10)).toBeNull();
    const kavita = clipBySlug("kavita-comercial")!;
    for (const at of [0, 12.6, kavita.duration!]) {
      const stretch = stretchOf(kavita, at)!;
      expect(stretch.to - stretch.from).toBeCloseTo(TEST.length, 5);
      expect(stretch.from).toBeGreaterThanOrEqual(0);
      expect(stretch.to).toBeLessThan(kavita.duration!);
    }
    // A stretch as quiet as a film with no sound is not one to compare.
    expect(stretchOf({ sound: true, duration: 60, wave: "0".repeat(120) }, 20)).toBeNull();
    expect(stretchOf({ sound: true, duration: 3, wave: "z" }, 1)).toBeNull();
  });
});

describe("one conversation at a time", () => {
  it("the scene: framed, sent, shown, compared, framed again, over — and everything of it is let go", () => {
    crew().invited();
    expect(crew()).toMatchObject({ guiding: true, cue: { id: "way" } });
    crew().preview();
    expect(interaction().panel?.kind).toBe("set");
    expect(crew()).toMatchObject({ cue: null, guiding: false, take: { stage: "frame", shot: null, direct: false } });
    // Nothing is sent before a framing is chosen.
    crew().send();
    expect(crew().take!.stage).toBe("frame");
    crew().frame("close");
    expect(interaction().framing).toBe("close");
    crew().frame("wide");
    crew().send();
    expect(crew().take).toMatchObject({ stage: "handoff", stills: "asked", speaking: "lara", shown: "wide" });
    // It cannot be compared before it is on the screen's way there, nor arrive before the pictures.
    crew().stillsTaken(true);
    crew().passOn();
    expect(crew().take!.speaking).toBe("andre");
    crew().arrive();
    expect(crew().take).toMatchObject({ stage: "result", shown: "wide" });
    crew().compare();
    expect(crew().take).toMatchObject({ stage: "compare", shown: "close", held: false });
    crew().flip();
    expect(crew().take!.shown).toBe("wide");
    crew().compare("close");
    crew().flip();
    expect(crew().take).toMatchObject({ shown: "close", held: true });
    crew().repeat();
    expect(crew().take).toMatchObject({ stage: "frame", stills: "none", shot: "wide" });
    crew().send();
    crew().finish();
    expect(crew().take).toBeNull();
    expect(interaction().panel).toBeNull();
    // A finished film is offered, once the room is the visitor's again.
    expect(crew().cue).toMatchObject({ id: "after", who: "andre" });
    expect(clipBySlug((crew().cue as { slug: string }).slug)!.section).toBe("apresentacoes");
  });

  it("where no pictures can be taken the two are compared in the booth, and nobody promises the screen", () => {
    crew().preview();
    crew().stillsTaken(false);
    crew().frame("close");
    crew().send();
    expect(crew().take).toMatchObject({ stage: "frame", stills: "unavailable" });
    crew().compare();
    expect(crew().take).toMatchObject({ stage: "compare", shown: "wide" });
    crew().repeat();
    expect(crew().take!.stills).toBe("unavailable");
    // Asked of the scene and refused in the middle of it: back to the framing, not left waiting.
    interaction().close();
    crew().preview();
    crew().frame("wide");
    crew().send();
    crew().stillsTaken(false);
    expect(crew().take).toMatchObject({ stage: "frame", stills: "unavailable" });
  });

  it("closed in the middle, by any way, it is over; and an answer that comes late is nobody's", () => {
    crew().preview();
    crew().frame("close");
    crew().send();
    interaction().close();
    expect(crew().take).toBeNull();
    for (const late of [() => crew().stillsTaken(true), crew().passOn, crew().arrive, crew().flip, () => crew().compare()]) late();
    expect(crew()).toMatchObject({ take: null, cue: null });
  });

  it("walked straight to, the set asks without the hello", () => {
    interaction().use(interactableById("set")!);
    expect(crew().take).toMatchObject({ direct: true, stage: "frame" });
    expect(crew().met).toBe(true);
  });

  it("asked to keep quiet it does, until it is called", () => {
    crew().say({ id: "invite", who: "lara" });
    crew().stayQuiet();
    expect(crew()).toMatchObject({ quiet: true, cue: null, met: true });
    // Leaving the floor changes nothing of what the visitor prefers.
    crew().leave();
    expect(crew().quiet).toBe(true);
    crew().callTeam();
    expect(crew()).toMatchObject({ quiet: false, cue: { id: "called", who: "lara" } });
  });

  it("a panel the visitor opens goes before any line", () => {
    crew().say({ id: "invite", who: "lara" });
    interaction().use(interactableById("category:edits")!);
    expect(crew().cue).toBeNull();
    expect(crew().met).toBe(true);
  });

  it("Andre puts a film forward, the strip takes it, and it goes when he is left", () => {
    crew().askAndre();
    expect(interaction().panel?.kind).toBe("guide");
    crew().choose("comercial");
    expect(crew()).toMatchObject({ pick: "kavita-comercial", talk: { step: "offer", slug: "kavita-comercial" } });
    expect(interaction().walk).toBe("kavita-comercial");
    crew().next();
    expect(crew().pick).toBe(another("kavita-comercial")!.slug);
    // One that cannot be walked through leaves the strip as it was.
    expect(interaction().walk).toBe("kavita-comercial");
    crew().watchPick();
    expect(interaction().film).toBe(another("kavita-comercial")!.slug);
    expect(crew().pick).toBeNull();
  });
});

describe("a film held for a conversation comes back as it was", () => {
  const watch = (slug: string, time: number, paused: boolean) => {
    interaction().use(watching(slug));
    if (paused) interaction().setPaused(true);
    Object.assign(filmClock, { slug, time });
  };

  it("at the same moment, held if it was held", () => {
    watch("kavita-comercial", 12.6, true);
    crew().callTeam();
    expect(interaction()).toMatchObject({ film: "kavita-comercial", paused: true });
    expect(interaction().panel?.kind).toBe("guide");
    expect(crew().talk.step).toBe("called");
    crew().preview();
    // The film makes room for the scene.
    expect(interaction().film).toBeNull();
    crew().frame("close");
    crew().send();
    crew().finish();
    expect(interaction()).toMatchObject({ film: "kavita-comercial", paused: true });
    expect(interaction().panel?.kind).toBe("clip");
    expect(walkLink.start).toBe(12.6);
    // Back at it, nobody offers another.
    expect(crew()).toMatchObject({ cue: null, kept: null });
  });

  it("playing again if it was playing", () => {
    watch("cosmos", 8, false);
    crew().callTeam();
    expect(interaction().paused).toBe(true);
    interaction().close();
    expect(interaction()).toMatchObject({ film: "cosmos", paused: false });
    // It never left the screen: it is not sent anywhere.
    expect(walkLink.start).toBeNull();
  });

  it("unless another was chosen since: the latest choice stays", () => {
    watch("kavita-comercial", 12.6, true);
    crew().callTeam();
    crew().preview();
    interaction().use(watching("sede-youtube"));
    expect(interaction().film).toBe("sede-youtube");
    expect(crew()).toMatchObject({ take: null, kept: null });
    interaction().close();
    expect(interaction().film).toBeNull();

    watch("kavita-comercial", 12.6, true);
    crew().callTeam();
    crew().preview();
    interaction().chooseWalk("novela-nvidia");
    interaction().close();
    expect(interaction()).toMatchObject({ film: null, panel: null, walk: "novela-nvidia" });
  });

  it("and when the floor is left, nothing comes back", () => {
    watch("cosmos", 8, false);
    crew().callTeam();
    crew().preview();
    // A ride closes what is open and leaves (WorldDirector).
    interaction().close();
    crew().leave();
    expect(crew()).toMatchObject({ take: null, kept: null, cue: null, pick: null });
  });

  it("closed after some of it was seen, another like it is offered; closed at once, or in silence, nothing is", () => {
    watch("cosmos", 9, false);
    interaction().close();
    expect(crew().cue).toMatchObject({ id: "ended", slug: "cosmos", next: another("cosmos")!.slug });
    crew().dismiss();
    watch("cosmos", 1, false);
    interaction().close();
    expect(crew().cue).toBeNull();
    crew().stayQuiet();
    watch("cosmos", 9, false);
    interaction().close();
    expect(crew().cue).toBeNull();
  });
});

describe("the same seconds without the sound and with it", () => {
  it("is offered once a film, when it is held; never of a silent one, with the sound off, or in silence", () => {
    interaction().use(watching("kavita-comercial"));
    filmClock.time = 12.6;
    interaction().setPaused(true);
    expect(crew().hearing?.slug).toBe("kavita-comercial");
    interaction().setPaused(false);
    expect(crew().hearing).toBeNull();
    interaction().setPaused(true);
    expect(crew().hearing).toBeNull();
    interaction().chooseFilm("terral-filme");
    interaction().setPaused(true);
    expect(crew().hearing).toBeNull();
    useSettings.setState({ sound: false });
    interaction().chooseFilm("cosmos");
    interaction().setPaused(true);
    expect(crew().hearing).toBeNull();
    useSettings.setState({ sound: true });
    crew().stayQuiet();
    interaction().chooseFilm("novela-nvidia");
    interaction().setPaused(true);
    expect(crew().hearing).toBeNull();
  });

  it("plays it twice, says which is which, and leaves the film where it was held", () => {
    const conduct = new StudioConduct();
    const senses: ConductSenses = { at: { x: 0, z: -6 }, speed: 0, panel: "clip", film: "kavita-comercial", paused: false, exploring: false, onStrip: false, inSight: false };
    const step = (seconds: number) => {
      for (let time = 0; time < seconds; time += 0.05) {
        if (filmClock.seek !== null) {
          filmClock.time = filmClock.seek;
          filmClock.seek = null;
        } else if (!interaction().paused) filmClock.time += 0.05;
        conduct.tick(0.05, senses, null);
      }
    };
    interaction().use(watching("kavita-comercial"));
    filmClock.time = 12.6;
    interaction().setPaused(true);
    crew().startTest();
    expect(crew().test?.phase).toBe("without");
    expect(filmClock.mute).toBe(true);
    step(TEST.length - 0.5);
    expect(crew().test?.phase).toBe("without");
    step(1);
    expect(crew().test?.phase).toBe("with");
    expect(filmClock.mute).toBe(false);
    step(TEST.length + 0.5);
    expect(crew().test).toBeNull();
    expect(interaction().paused).toBe(true);
    expect(filmClock.time).toBeCloseTo(12.6, 1);
  });

  it("stopped, or another film put on in the middle: the sound is never left off", () => {
    interaction().use(watching("kavita-comercial"));
    filmClock.time = 12.6;
    interaction().setPaused(true);
    crew().startTest();
    crew().endTest();
    expect(filmClock).toMatchObject({ mute: false, seek: 12.6 });
    useCrew.setState({ offered: [] });
    interaction().setPaused(false);
    filmClock.time = 20;
    interaction().setPaused(true);
    crew().startTest();
    interaction().chooseFilm("cosmos");
    expect(crew().test).toBeNull();
    expect(filmClock.mute).toBe(false);
  });

  it("a film the browser would not play is said to be held, until it is asked for again", () => {
    interaction().use(watching("cosmos"));
    crew().setBlocked(true);
    interaction().setPaused(true);
    expect(crew()).toMatchObject({ blocked: true, hearing: null });
    interaction().setPaused(false);
    expect(crew().blocked).toBe(false);
  });
});

describe("who speaks, and when", () => {
  const about: ConductSenses = { at: { x: MEDIA_ARRIVAL.x, z: -6.3 }, speed: 0, panel: null, film: null, paused: false, exploring: false, onStrip: false, inSight: true };
  const run = (conduct: StudioConduct, seconds: number, senses: Partial<ConductSenses> = {}, staff: Crew | null = null) => {
    for (let time = 0; time < seconds; time += 1 / 30) {
      const { panel, film, paused, exploring } = interaction();
      const at = senses.at ?? about.at;
      conduct.tick(1 / 30, { ...about, panel: panel?.kind ?? null, film, paused, exploring, onStrip: at !== null && onStrip(at), ...senses }, staff);
      staff?.update(1 / 30, at ? { x: at.x, y: MEDIA.y, z: at.z } : null, null, interaction().panel !== null);
    }
  };

  it("invites once, when Lara is in sight, for a while, and never again", () => {
    const conduct = new StudioConduct();
    run(conduct, 4, { inSight: false });
    expect(crew().cue).toBeNull();
    run(conduct, 0.2);
    expect(crew().cue).toMatchObject({ id: "invite", who: "lara" });
    run(conduct, LINGER.invite + 0.5);
    expect(crew().cue).toBeNull();
    run(conduct, 30);
    run(conduct, 0.5, { at: null });
    run(conduct, 30);
    expect(crew().cue).toBeNull();
  });

  it("does not, to somebody already at something", () => {
    const conduct = new StudioConduct();
    interaction().use(watching("cosmos"));
    run(conduct, 3);
    interaction().close();
    crew().dismiss();
    run(conduct, 5);
    expect(crew().cue).toBeNull();
    expect(crew().met).toBe(true);
  });

  it("says how the strip works to whoever stops on it, once, and not to who walks it already", () => {
    const strip = { at: { x: 5, z: STRIP.a.z } };
    const conduct = new StudioConduct();
    run(conduct, 0.3, { ...strip, speed: 2, inSight: false });
    expect(crew().cue).toBeNull();
    run(conduct, 0.8, strip);
    expect(crew().cue?.id).toBe("strip");
    run(conduct, 0.2);
    expect(crew().cue).toBeNull();
    run(conduct, 3, strip);
    expect(crew().cue).toBeNull();

    const other = new StudioConduct();
    interaction().setExploring(true);
    run(other, 1, strip);
    interaction().setExploring(false);
    run(other, 3, strip);
    expect(crew().cue).toBeNull();
  });

  it("asked to be left alone, says nothing anywhere", () => {
    crew().stayQuiet();
    const conduct = new StudioConduct();
    run(conduct, 5);
    run(conduct, 3, { at: { x: 5, z: STRIP.a.z } });
    expect(crew().cue).toBeNull();
  });

  it("Lara waits at the lit door for whoever is on the way, and lets it be when they go elsewhere", () => {
    const staff = new Crew("media", { canSit: () => true, seed: 3 });
    const conduct = new StudioConduct();
    run(conduct, 2, {}, staff);
    crew().invited();
    crew().walkThere();
    run(conduct, 3, {}, staff);
    expect(crew()).toMatchObject({ guiding: true, cue: null });
    const { specialist } = staff;
    expect(specialist.isAt("door")).toBe(true);
    expect(specialist.state).toBe("presenting");
    // Nearer, and then away: she goes back to her work.
    run(conduct, 1, { at: { x: 8, z: -10 } }, staff);
    expect(crew().guiding).toBe(true);
    run(conduct, 1, { at: { x: 2, z: -2 } }, staff);
    expect(crew().guiding).toBe(false);
    run(conduct, 1, { at: { x: 2, z: -2 } }, staff);
    expect(specialist.state).not.toBe("presenting");
  });

  it("the scene passes from her to him: her line is over before his hand, his hand before the screen; and she walks behind the camera", () => {
    const staff = new Crew("media", { canSit: () => true, seed: 3 });
    const conduct = new StudioConduct();
    run(conduct, 1, {}, staff);
    crew().preview();
    let last = staff.specialist.where;
    for (let step = 0; step < 300; step += 1) {
      run(conduct, 1 / 30, {}, staff);
      const now = staff.specialist.where;
      // She walks there: never put there.
      expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThan(0.08);
      last = now;
    }
    expect(staff.specialist.isAt("set")).toBe(true);
    expect(inSetPicture(last.x, last.z)).toBe(false);
    crew().frame("close");
    crew().send();
    run(conduct, 0.2, {}, staff);
    crew().stillsTaken(true);
    run(conduct, HANDOFF.line - 0.6, {}, staff);
    expect(crew().take).toMatchObject({ stage: "handoff", speaking: "lara" });
    // She has turned to him, and he to her.
    const toHim = Math.atan2(staff.director.where.x - last.x, staff.director.where.z - last.z);
    expect(Math.abs(Math.atan2(Math.sin(staff.specialist.heading - toHim), Math.cos(staff.specialist.heading - toHim)))).toBeLessThan(0.3);
    run(conduct, 0.7, {}, staff);
    expect(crew().take).toMatchObject({ stage: "handoff", speaking: "andre" });
    run(conduct, HANDOFF.reach + 0.1, {}, staff);
    expect(crew().take).toMatchObject({ stage: "result", shown: "close" });
    crew().compare();
    run(conduct, TURNS + 0.1, {}, staff);
    expect(crew().take!.shown).toBe("close");
    // The pictures late: he does not reach for a screen with nothing to show.
    crew().repeat();
    crew().send();
    run(conduct, HANDOFF.line + 2, {}, staff);
    expect(crew().take).toMatchObject({ stage: "handoff", speaking: "lara" });
  });

  it("met in the set's doorway she gets out of it, whichever side the visitor comes from: nobody is kept in", () => {
    const door = (SET_DOOR.z0 + SET_DOOR.z1) / 2;
    for (const seed of [1, 2, 3, 4]) {
      for (const inside of [true, false]) {
        const staff = new Crew("media", { canSit: () => true, seed });
        staff.hush(true);
        const { specialist } = staff;
        const feet = (x: number, z: number) => ({ x, y: MEDIA.y, z });
        const away = feet(-10, -3);
        for (let time = 0; time < 1; time += 1 / 30) staff.update(1 / 30, away, null, false);
        specialist.send("set", 60);
        if (!inside) {
          // From within: she is behind the camera, and comes out by the door as they come in.
          for (let time = 0; time < 12; time += 1 / 30) staff.update(1 / 30, away, null, false);
          specialist.send("door", 60);
        }
        for (let time = 0; time < 20 && !(Math.abs(specialist.where.x - SET_DOOR.x) < 0.7 && specialist.where.z < SET_DOOR.z1 + 0.2); time += 1 / 30) staff.update(1 / 30, away, null, false);
        expect(Math.abs(specialist.where.x - SET_DOOR.x), `seed ${seed}`).toBeLessThan(0.75);
        // The visitor, right before her in it, waiting to go through.
        const visitor = feet(specialist.where.x + (inside ? -1 : 1), door);
        for (let time = 0; time < 2.4; time += 1 / 30) staff.update(1 / 30, visitor, null, false);
        const { x, z } = specialist.where;
        // Off the line they are to take, by more than two bodies.
        expect(Math.abs(z - door) > 0.95 || (inside ? x > SET_DOOR.x + 1.6 : x < SET_DOOR.x - 1.6), `seed ${seed} ${inside ? "in" : "out"}: ${x.toFixed(2)},${z.toFixed(2)}`).toBe(true);
      }
    }
  });

  it("Lara keeps to the set: its door, its camera, its light — never across the strip or before the screen", () => {
    const staff = new Crew("media", { canSit: () => true, seed: 11 });
    staff.hush(true);
    const seen = new Set<string>();
    for (let time = 0; time < 400; time += 1 / 20) {
      staff.update(1 / 20, null, null, false);
      const { x, z } = staff.specialist.where;
      expect(z, `${x.toFixed(1)},${z.toFixed(1)}`).toBeLessThan(STRIP.a.z - STRIP.half - 0.5);
      if (staff.specialist.speed === 0) for (const id of ["door", "set", "light"]) if (staff.specialist.isAt(id)) seen.add(id);
    }
    expect([...seen].sort()).toEqual(["door", "light", "set"]);
  });
});

describe("where it is seen from", () => {
  it("whoever comes out of either lift has Lara in the picture, at the door, from the side, with nothing solid between", () => {
    const { keeper } = SET_DOOR;
    for (const z of [-6.3, -10.8]) {
      const from = { x: MEDIA_ARRIVAL.x, z };
      expect(sees(from, keeper)).toBe(true);
      // The camera stands some three metres behind them and looks straight down the room, as the strip runs.
      const off = Math.atan2(z - keeper.z, from.x + 2.9 - keeper.x);
      expect(Math.abs(off), String(z)).toBeLessThan(Math.atan(Math.tan((23 * Math.PI) / 180) * (16 / 9) * 0.9));
      // In nobody's way: not behind the visitor's own character, in the middle of the picture.
      expect(Math.abs(off)).toBeGreaterThan(0.12);
    }
    // The room's mass hides the set from the screen's side.
    expect(sees({ x: -12, z: -13 }, { x: 0, z: -15.4 })).toBe(false);
  });

  it("the two framings: all of the set and the body; and the head and shoulders with air over the hair, for the tallest and the shortest", () => {
    for (const crown of [1.45, 1.55, 1.66]) {
      const wide = takesIn("wide", crown);
      expect(wide.foot).toBeLessThan(0);
      expect(wide.top).toBeGreaterThan(crown + 0.5);
      const close = takesIn("close", crown);
      expect(close.top).toBeGreaterThan(crown + 0.05);
      expect(close.foot).toBeGreaterThan(crown - 0.7);
      // What the lens takes in at the stool is that, and no less.
      for (const shot of ["wide", "close"] as const) {
        const { position, target, fov } = shotView(shot, crown);
        const reach = Math.tan((fov * Math.PI) / 360) * (position[0] - target[0]);
        const { foot, top } = takesIn(shot, crown);
        expect(target[1] - MEDIA.y + reach).toBeCloseTo(top, 3);
        expect(target[1] - MEDIA.y - reach).toBeCloseTo(foot, 3);
      }
      expect(shotView("close", crown).fov).toBeLessThan(shotView("wide", crown).fov / 3);
      // On a phone held upright the head is over the sheet at the foot of the picture.
      const upright = setView("close", 0.5, crown);
      const reach = Math.tan((upright.fov * Math.PI) / 360) * (upright.position[0] - upright.target[0]);
      const down = (upright.target[1] - MEDIA.y + reach - close.foot) / (2 * reach);
      expect(down).toBeLessThan(0.65);
    }
  });

  it("a film put forward is brought into sight along the wall, and none of its row runs off it", () => {
    for (const category of CATEGORIES) {
      const middle = ARCHIVE_TABS.find((tab) => tab.category === category.id)!.x;
      expect(rowWith(category.wall, middle, null)).toEqual(rowOf(category.wall, middle));
      category.wall.forEach((film, index) => {
        const row = rowWith(category.wall, middle, film.slug);
        expect(row[index]!.x, film.slug).toBeCloseTo(FORWARD, 6);
        for (const place of row) {
          if (!place) continue;
          expect(place.x + place.width / 2).toBeLessThanOrEqual(ARCHIVE.left + 1e-5);
          expect(place.x - place.width / 2).toBeGreaterThanOrEqual(ARCHIVE.right - 1e-5);
        }
      });
    }
  });

  it("Andre is come to from behind his chair, and seen when spoken to", () => {
    const staff = new Crew("media", { canSit: () => true, seed: 5 });
    staff.update(1 / 30, null, null, false);
    const { stand } = MEDIA.guide!;
    const at = staff.director.where;
    expect(Math.hypot(at.x - CHAIRS.andre.x, at.z - CHAIRS.andre.z)).toBeLessThan(0.5);
    expect(talkView("media", at, Math.atan2(stand!.x - at.x, stand!.z - at.z))).not.toBeNull();
    // And the way into the set is not through where Lara stands.
    expect(withinReach("media", STUDIO.set.camera.x + 1.7, STUDIO.set.camera.z + 0.2)?.kind).toBe("set");
    expect(Math.hypot(SET_DOOR.keeper.x - SET_DOOR.x, SET_DOOR.keeper.z - (SET_DOOR.z0 + SET_DOOR.z1) / 2)).toBeGreaterThan(1.2);
  });
});

describe("the words", () => {
  it("are whole in the three languages, short, with no dash in them and nobody's name to fill in", () => {
    for (const locale of LOCALES) {
      const { crew: words, monitor } = DICTIONARIES[locale].studio;
      expect(monitor).toBeDefined();
      const { framed, result, offer, offerWhole, ...plain } = words.lines;
      const lines = [...Object.values(plain), ...Object.values(framed), ...Object.values(result), offer("Terral"), offerWhole("Terral")] as string[];
      for (const line of lines) {
        expect(line.length, `${locale}: ${line}`).toBeGreaterThan(8);
        expect(line.length, `${locale}: ${line}`).toBeLessThan(110);
        expect(line, locale).not.toMatch(/[—–]|undefined/);
      }
      const { watch, like, see, ...options } = words.options;
      for (const option of [...Object.values(options), watch("1:00"), like("Terral"), see("Terral")] as string[]) expect(option.length, `${locale}: ${option}`).toBeLessThan(36);
      expect(offer("Terral")).toContain("Terral");
      expect(words.making.cuts(5, "00:03", "00:23", "00:05")).toContain("5");
      // Never says that anything was recorded or put online.
      expect(lines.join(" ").toLowerCase()).not.toMatch(/grava(do|mos)|publica|recorded|published/);
      expect(words.scene.note.length).toBeGreaterThan(40);
    }
    expect(DICTIONARIES.pt.studio.crew.lines.invite).toBe("Quer dirigir uma cena comigo? Você escolhe o plano e o Andre mostra no telão.");
    expect(categoryById("bastidores").films.length).toBeGreaterThan(0);
  });
});
