import type { CharacterId, GuideFloor, StaffId } from "@/data/characters";
import type { LoungeQuestion } from "@/data/lounge";
import type { NetworkId } from "@/data/social";
import type { ShotId } from "@/game/camera/shots";
import type { InteractionKind } from "@/game/interaction/interactables";
import type { QualityPreference, QualityTier } from "@/game/quality/profiles";
import type { SentenceId } from "@/game/world/lobby/sentences";
import type { BayId, FloorId } from "@/game/world/places";
import type { ZoneId } from "@/game/world/zones";
import type { ExperienceErrorCode, ExperienceErrorKind } from "@/store/experience";
import type { LightSection } from "@/lib/experience-mode";

/** What the controls guide explains. Zooming and the sound's key exist with a keyboard and a mouse only. */
export type ControlId = "move" | "run" | "look" | "zoom" | "use" | "sound";
export type TouchControlId = Exclude<ControlId, "zoom" | "sound">;

/**
 * Every word the interface says, per language. A new text is a key here first: the type makes
 * the three dictionaries fail to compile until all of them have it.
 *
 * The game never writes a sentence. It hands the interface an id or a code (a zone, a shot, a
 * character, a quality tier, an error code) and the sentence is looked up here by that id: the
 * groups keyed by those ids are `Record`s over the game's own types, so a new id is a compile
 * error in the dictionaries until it has its words in the three languages.
 */
export interface Dictionary {
  loading: {
    /** The small technical tag under the wordmark. */
    tag: string;
    languages: string;
    loading: string;
    ready: string;
    preparing: string;
    downloading: (received: string, total: string) => string;
    raising: string;
    compiling: string;
    reflecting: string;
    done: string;
    enter: string;
    /** Accessible name of the progress bar. */
    progress: string;
    /** Said when the browser is drawing without the graphics card, with the way to the text version. */
    slow: string;
  };
  noscript: { text: string };
  meta: { title: string; description: string };

  /** How the place signs every screen after the loading. */
  brand: {
    /** The word beside "MilWeb" in the wordmark. */
    place: string;
    /** The small technical tag in a corner. */
    tag: string;
  };

  /** The 3D picture itself. */
  scene: {
    /** Accessible name of the canvas. */
    label: string;
  };

  /** Choosing who walks in. */
  select: {
    /** Which build this is; `stageName` joins it where there is room. */
    stage: string;
    stageName: string;
    title: string;
    start: string;
    tour: string;
    /** Shown while anybody on the roster is a stand-in. */
    provisional: string;
    /** The field for what the visitor wants to be called: optional, and it stays in the browser. */
    name: { label: string; placeholder: string; hint: string };
  };

  /** The line under each name on the selection screen. The names are not translated. */
  characters: Record<CharacterId, { line: string }>;

  /** Where the visitor is standing, in the corner of the game. */
  zones: Record<ZoneId, string>;

  /** The game's menu. */
  menu: {
    /** The corner button that opens it. */
    open: string;
    character: string;
    /** Under the name, while that model is a stand-in. */
    provisional: string;
    change: string;
    controls: string;
    /** Over the list of stops: the lift, for whoever would rather not walk to it. */
    floors: string;
    /** Over the list of Rick's networks: the same links the things of the office lead to. */
    networks: string;
    /** Opens the index of every project of the Projects floor. */
    projects: string;
    /** Who is walking about, when they said what to be called: their name, and who they chose to be. */
    visitor: (name: string, character: string) => string;
  };

  /** How to move: what to press or do, and what it does. */
  controls: {
    actions: Record<ControlId, string>;
    keyboard: Record<ControlId, string>;
    touch: Record<TouchControlId, string>;
    /** Accessible name of the on-screen stick. */
    stick: string;
    /** Whose the mouse is: how to give it to the scene, and how to get the cursor back. */
    pointer: { free: string; held: string };
    /** On a floor with something overhead to see whole (the Lab's intelligence): the key that composes the camera on it, and what it does. */
    reframe: { key: string; action: string };
  };

  graphics: {
    /** The corner button that opens the options outside the game. */
    open: string;
    title: string;
    options: Record<QualityPreference, { label: string; note: string }>;
    /** A tier's name inside a sentence. */
    tiers: Record<QualityTier, string>;
    /** Beside "automatic": the tier the detection settled on. */
    running: (tier: string) => string;
    /** A tier forced by `?quality=` for this visit. */
    override: (tier: string) => string;
    /** The live frame rate (null until it has been measured) and pixel ratio. */
    stats: (fps: number | null, pixelRatio: string) => string;
  };

  /** The composed views of the building. */
  tour: {
    title: string;
    back: string;
    /** Accessible name of the pair of arrows. */
    views: string;
    previous: string;
    next: string;
  };

  /** The name of each view and the line under it. */
  shots: Record<ShotId, { title: string; note: string }>;

  /** The recoverable failure screen. */
  error: {
    label: string;
    headline: Record<ExperienceErrorKind, string>;
    /** The sentence for each error code. The technical detail under it is never translated. */
    reason: Record<ExperienceErrorCode, string>;
    retry: string;
  };

  /** The page shown when the device cannot run WebGL 2. */
  fallback: {
    message: string;
    open: string;
    tip: string;
  };

  /** The 404. One route serves every address, so it speaks Portuguese first and the other two below. */
  notFound: {
    /** The page's <title>. */
    title: string;
    label: string;
    message: string;
    back: string;
    /** Accessible name of the wordmark, which is a link to the entrance. */
    home: string;
    /** The line at the foot of the page. */
    studio: string;
  };

  /** What the key does, for each kind of thing within reach. */
  interact: {
    /** The key, as it is written on a keyboard. */
    key: string;
    /** The button that stands in for the key on a touch screen. */
    button: string;
    prompts: Record<InteractionKind, string>;
    /** The prompt at a screen of the Projects floor: its presentation opens. */
    enter: string;
    close: string;
  };

  /** The office's aquarium, looked into: the bar along the foot of the screen (what kind of thing, its name, who lives in it). */
  aquarium: { label: string; title: string; line: string };

  /** The floors the lifts go to: the name, and the line under it on the wall and on the panel. */
  floors: Record<FloorId, { name: string; line: string }>;

  /** The panel inside a cabin, and the ride. */
  lift: {
    title: string;
    /** The lobby's own row on the panel. */
    ground: string;
    groundLine: string;
    here: string;
    /** "Floor 03": on the panel and over the name on each floor's wall. */
    level: (number: string) => string;
    /** The lobby's number. */
    groundMark: string;
    up: string;
    down: string;
    failed: string;
  };

  /** Words painted on the floors' walls. */
  walls: {
    /** Under a study nobody ordered. */
    concept: string;
    /** Under work that was ordered and delivered. */
    client: string;
    /** On the big screen of the media floor while nothing plays: what to do to see something. */
    idle: string;
    /** What a sheet of the sketch room is called, before its number: "Sketch 03". */
    sketch: string;
    /** What a piece of the Lab is called, before its number: "Experiment 03". */
    experiment: string;
    /** Over each bay of the gallery of projects: what hangs there, in a word or two. */
    bays: Record<BayId, string>;
    /** Over the plate beside the Projects floor's featured project. */
    featured: string;
  };

  /** The sentence on the slab in the lobby, and the panel that says where it comes from. */
  memorial: {
    title: string;
    quote: string;
    /** As it was said, when `quote` is a translation; null when it is the original. */
    original: string | null;
    author: string;
    source: string;
    note: string;
  };

  /**
   * The other sentences on the lobby's walls, each as the memorial's is: real, with where and
   * when it was said, and — where `quote` is a translation — what was actually said.
   */
  sentences: Record<SentenceId, { quote: string; original: string | null; author: string; source: string; note: string }>;

  /**
   * The desk in the lobby. Nobody's name is translated. `visitor` is what the visitor asked to
   * be called, or "" when they did not say: each sentence has to read well both ways.
   */
  reception: {
    title: string;
    /** At the desk: the first thing the receptionist says. */
    greeting: (name: string, visitor: string) => string;
    /** From across the lobby, as she waves: her hello and her question. */
    hello: (name: string, visitor: string) => string;
    directory: string;
    way: string;
    /** Her question, at the desk: does the visitor want to see the building, or is it quick? */
    ask: string;
    /** The two answers to it. */
    tour: string;
    hurry: string;
    /** In a hurry: what she says before Rick's own words on how he works. */
    hurryLead: string;
    /** The headings over his words. */
    topics: { process: string; time: string; budget: string; support: string };
    /** Over the ways to talk to him. */
    channels: string;
  };

  /** The panel of a piece of work. */
  /** The presentation of a project of the Projects floor (the 3D Projects Experience), and the index of all of them. */
  project: {
    chapters: { overview: string; challenge: string; experience: string; making: string; contact: string };
    /** Over the presentation: the bay, and where the project is in the floor's list: "Destaques · projeto 01 / 27". */
    position: (bay: string, at: string, of: string) => string;
    previous: string;
    next: string;
    /** Over the chapters' list in the first chapter. */
    contents: string;
    /** Under the way to a project of one's own. */
    quoteHint: string;
    /** What the presentation's keys do. */
    keys: string;
    /** Over a film of the project. */
    film: string;
    /** Over the project's screens. */
    screens: string;
    /** On the card of the next project, at the foot of the last chapter. */
    upNext: string;
    index: {
      title: string;
      /** Under the title: how many projects in how many bays, and what choosing one does. */
      lead: (projects: number, bays: number) => string;
      keys: string;
      /** What the marks on a card mean. */
      film: string;
      live: string;
    };
  };

  exhibit: {
    problem: string;
    result: string;
    stack: string;
    visit: string;
    /** Said of every piece in the sketch room. */
    concept: string;
    client: (name: string) => string;
    unnamedClient: string;
    /** The way from a piece to a project of one's own: WhatsApp, with the piece named. */
    quote: string;
    /** What that message starts as: who writes, if they said, and the piece they saw. */
    message: (visitor: string, title: string) => string;
    /** One of a piece's screens, by its number: what the button that puts it on the wall is called. */
    frame: (number: string) => string;
    /** The piece as each kind of screen shows it: over the pictures, and the name of each device. */
    devices: { title: string; desktop: string; tablet: string; phone: string };
  };

  /**
   * The Lab's gallery of experiments (lab/Showcase.ts, play/ShowcasePanel.tsx): what its long
   * panel says of each of the six, what is done with each, and how each was made. The names of
   * the technologies, the addresses and the catalogue's own account of each come from the data.
   */
  showcase: {
    title: string;
    /** The group of the six buttons, for a screen reader. */
    choose: string;
    /** One of them, for a screen reader: "Experiment 04: Black Hole". */
    item: (number: string, name: string) => string;
    /** Which of how many is shown: "02 / 06". */
    position: (number: string, total: string) => string;
    /** Under an experiment's main button: how it was made, in the same panel. */
    how: string;
    /** From how it was made back to the experiment. */
    back: string;
    /** Out of the gallery (beside the key's name: "Esc"). */
    exit: string;
    /** The keys, for whoever asks: arrows, Enter, Esc. */
    keys: string;
    /** The three parts of how an experiment was made, and what follows them. */
    challenge: string;
    decision: string;
    result: string;
    /** Beside a link that opens another tab. */
    newTab: string;
    /** Before what somebody of the floor says of the experiment shown: their name. */
    says: (name: string) => string;
    /** What somebody of the floor says of each to a guide's visitor, by its slug: a question that is answered by going to see it. */
    invites: Readonly<Record<string, string>>;
    /** After the question: "It is experiment 04." */
    is: (number: string) => string;
    /** Each of the six, by its slug. */
    pieces: Readonly<
      Record<
        string,
        {
          /** Its name as the panel writes it, and a second line of it where it has one (the film's). */
          name: string;
          subtitle?: string;
          /** What is done with it, in a line. */
          line: string;
          /** Its main button. */
          action: string;
          /** What somebody of the floor says of it while the panel is looked at. */
          says: string;
          /** How it was made: what was hard, and what was decided. What can be seen of it is the catalogue's own account. */
          challenge: string;
          decision: string;
          /** What of this panel is a demonstration and not the project itself, said plainly. */
          honest: string;
        }
      >
    >;
    /** LLM Interview Academy: a question, a sample answer and its correction. The question and the two answers are not here: they are English in every language. */
    academy: {
      question: string;
      sample: string;
      corrected: string;
      /** Why the word was added, in the visitor's language. */
      explain: string;
      /** For a screen reader, after the corrected sentence: the word the correction added. */
      added: (word: string) => string;
      retry: string;
      open: string;
    };
    /** My Company AI: a request crossing the office. */
    company: {
      /** Over the office: nothing here calls an agent. */
      label: string;
      /** The request, as an example. */
      task: string;
      /** Before the request: "Task". */
      taskLabel: string;
      roles: Readonly<Record<"coordination" | "research" | "creation" | "review", string>>;
      /** What each post is doing while the request is at it. */
      doing: Readonly<Record<"coordination" | "research" | "creation" | "review", string>>;
      /** Before anything is sent. */
      waiting: string;
      delivered: string;
      /** The text handed in, and the same text after a revision. */
      draft: string;
      revised: string;
      revise: string;
      revisedLabel: string;
      repeat: string;
      /** Under the delivery: nothing leaves this page. */
      nothing: string;
    };
    /** Rick Clone: how a question becomes a spoken answer, shown on a head that is nobody's. */
    clone: {
      label: string;
      /** The two questions, and the steps each one's answer goes through: a short name and a sentence. */
      questions: readonly { readonly ask: string; readonly steps: readonly { readonly name: string; readonly says: string }[] }[];
      /** Under the head: it is a drawing, not Rick and not his voice. */
      note: string;
      again: string;
    };
    /** The black hole: the way to the Lab's core. */
    hole: {
      going: string;
      /** Under the moving picture: what it is. */
      note: string;
    };
    /** In place of a picture that did not come. */
    missing: string;
    /** The film. */
    film: {
      /** Under the frame: what the picture is. */
      note: string;
    };
    /** MilClip: a cut marked out of a wide film. */
    clip: {
      original: string;
      vertical: string;
      /** The slider that moves the window of the cut, for a screen reader, and what it says of where it is. */
      window: string;
      windowAt: (percent: number) => string;
      start: string;
      end: string;
      /** A mark's moment, for a screen reader: "7.5 seconds". */
      moment: (clock: string) => string;
      /** The length of the cut: "6.0 s". */
      length: (seconds: string) => string;
      redo: string;
      /** While the cut plays, and once it has. */
      playing: string;
      played: string;
      /** Whose film the excerpt is. */
      credit: string;
      /** Why there is no caption on it. */
      silent: string;
      /** A preview is not a file. */
      preview: string;
      /** The film did not load: the still stands in. */
      failed: string;
      /** Neither the film nor its still came. */
      failedAll: string;
      /** On a narrow screen: which of the two pictures is shown. */
      show: string;
    };
  };

  /**
   * The black hole a visitor makes at the Lab's pit with one line of Python (lab/Hole.ts,
   * play/HolePanel.tsx). The code itself is not here: it is the same in every language, with a
   * decimal point, because it is what runs.
   */
  hole: {
    /** For a screen reader: what kind of thing this is, and its name. */
    label: string;
    title: string;
    /** What is asked first: what to type, with a keyboard and with a finger. */
    invite: string;
    inviteTouch: string;
    /** The field, for a screen reader: a mass in solar masses, and the range it takes. */
    mass: string;
    run: string;
    /** Under the code while it is edited: what the first line does. And once it has run: what the second did. */
    assign: string;
    multiply: string;
    /** Nothing typed; and anything that is not a whole number in the range. */
    empty: string;
    invalid: string;
    /** Enter pressed before Python has loaded. */
    preparing: string;
    /** The result, in two lines: "10 solar masses", "Horizon radius ≈ 29.5 km" — the numbers come formatted. */
    suns: (mass: string) => string;
    radius: (radius: string) => string;
    /** A run after another with a different mass: "10 → 20 solar masses", "29.5 → 59 km". */
    sunsCompared: (massBefore: string, mass: string) => string;
    radiusCompared: (radiusBefore: string, radius: string) => string;
    /** By the result: what the picture is and is not. */
    note: string;
    /** What Leon asks after a run: for a mass that can be doubled, and for one that cannot. */
    double: string;
    compare: string;
    change: string;
    back: string;
    /** Python could not be loaded: what is said, and what can be done. */
    failed: string;
    retry: string;
    /** Takes the visitor to the gallery's own black hole, which needs no Python. */
    gallery: string;
    /** At the foot, small: what runs the line. */
    engine: string;
  };

  /** The core of the Lab, and its panel: every technology the building's pieces were made with. */
  technologies: {
    title: string;
    lead: string;
    /** "38 projects · 34 technologies": under the core, and over the list. */
    total: (pieces: number, techs: number) => string;
    /** How many pieces use one: "in 12 projects". */
    used: (count: number) => string;
  };

  /** The counter of the Projects floor, where a quote is asked for. */
  quote: {
    title: string;
    /** Over the steps of a project. */
    process: string;
    /** Where the rest is answered: the office, at the top of the building. */
    office: string;
  };

  /** The office: the desk, and how to reach Rick. */
  contact: {
    title: string;
    lead: string;
    whatsapp: string;
    /** What the WhatsApp message starts with; `visitor` is their name, or "" when they did not say. */
    message: (visitor: string) => string;
    email: string;
    linkedin: string;
    github: string;
    delivers: string;
  };

  /**
   * The things that lead to Rick's networks. For each: its name (a brand's: not translated), what
   * one does there in a few words, a line more, and what opening it is called.
   */
  social: {
    networks: Record<NetworkId, { name: string; lead: string; line: string; action: string }>;
    /** In place of the action, on a thing whose address is not known yet. */
    soon: string;
    /** For a screen reader, after the action: it leaves the building. */
    newTab: string;
  };

  /** The office's host: the figure that stands for Rick. `visitor` is their name, or "". */
  /** The guides of the floors nobody receives on (data/characters.ts, GUIDES; game/world/floors/Guide.ts). */
  guides: {
    /** What every guide is: over its name on its plate, and in its panel. */
    kind: string;
    /** Each guide's post. */
    roles: Record<GuideFloor, string>;
    /** Each floor as a department, in its guide's panel. */
    departments: Record<GuideFloor, string>;
    /** What the key does in front of a guide. */
    talk: Record<GuideFloor, string>;
    /** What a guide says as it waves, a step out of the lift. */
    hello: (floor: GuideFloor, visitor: string) => string;
    /** What a guide says when spoken to: its floor, in two or three sentences. */
    intro: Record<GuideFloor, string>;
    /** Over the ways a guide offers. */
    ways: string;
    /** The ways that are not a piece, a category or a station of the floor (those go by their own names). */
    options: {
      featured: (name: string) => string;
      index: string;
      quote: string;
      cinema: string;
      core: string;
      skill: string;
      gallery: string;
      hole: string;
    };
    /** Under a way that leads somewhere: the sede takes the visitor there. */
    goes: string;
    /** At the foot of a guide's panel: what the guide is. */
    note: Record<GuideFloor, string>;
    /**
     * Each floor's specialist (data/characters.ts, SPECIALISTS): their post, what the key does in
     * front of them, what they say spoken to, and, at the foot of their panel, what they are.
     */
    specialists: Record<GuideFloor, { role: string; talk: string; intro: string; note: string }>;
    /** Over what somebody does on their floor, in their panel. */
    dutiesTitle: string;
    /** What each of them does there: three or four short lines. */
    duties: Record<StaffId, readonly string[]>;
    /** Under a director's post: who works with them. */
    leads: (name: string, role: string) => string;
    /** Under a specialist's post: who they answer to. */
    answers: (name: string, role: string) => string;
    /** A specialist's first way: calling the director of the floor over to the visitor. */
    call: Record<GuideFloor, string>;
    /** ... and the line under it. */
    callLine: Record<GuideFloor, string>;
    /** Over whoever else in the building can be asked: the other directors, and Rick. */
    elsewhere: string;
    /** Rick, at the head of MilWeb, in that list: his post. */
    president: string;
  };
  host: {
    /** From across the room, as he waves: one short line. */
    hello: (visitor: string) => string;
  };

  /**
   * The conversation in the office's lounge. The questions are worded here; what is answered is
   * data (src/data/lounge.ts), and is the light site's own words.
   */
  lounge: {
    /** Over the title: where this is. */
    label: string;
    title: (host: string) => string;
    /** While the host walks over and sits down. */
    coming: (host: string) => string;
    /** Over the list of questions. */
    lead: string;
    questions: Record<LoungeQuestion, string>;
    /** Over a question that has been asked. */
    asked: string;
    back: string;
    end: string;
    /** The last step: asking for a quote, on WhatsApp. */
    quote: string;
  };

  /** What the office says of Rick himself. */
  office: {
    /**
     * A sentence of his, in the first person, on the steel of the shelving's alcove, over the
     * tools he works with: what he is as a programmer. One short sentence, set as large as the
     * steel lets it be.
     */
    statement: string;
    /**
     * On the wall of commits: whose year it is, how many contributions it had (`count` comes
     * already written in the language's own way, and the sentence begins with it), the two
     * ends of the scale of shades, and the day the picture was taken.
     */
    commits: {
      label: string;
      total: (count: string) => string;
      less: string;
      more: string;
      asOf: (date: string) => string;
    };
  };

  /** The building as a page of text (SiteIndex): what is read where the 3D is not seen. */
  index: {
    title: string;
    intro: string;
    /** The link to a film's own file. */
    watch: string;
    /** The building's name, as the page's one heading. */
    name: string;
    /** What the studio makes and whose it is, after the name in that heading. */
    what: string;
    /** What Rick is to the studio. */
    founder: string;
    /** The questions asked before hiring, and his answers (the lounge's). */
    questions: string;
    /** The link that brings this page of text up over the scene, and the one that puts it away. */
    open: string;
    close: string;
    /**
     * The Lab's exercise (a black hole made with one line of Python), as it is read where there is
     * no scene and no interpreter: what it is, and under its two lines of code an example written
     * out — not a run.
     */
    hole: { title: string; line: string; example: string };
  };

  /**
   * The Light version (components/light): a clean portfolio page with no 3D, showing what the
   * studio makes for clients. What it shows is the data's and the rest of this dictionary's;
   * these are only the words of its own frame.
   */
  light: {
    /** Its name: in its corner, and on every link that leads to it from the building. */
    name: string;
    /** Its title and description, for search engines and shared links. */
    meta: { title: string; description: string };
    /** The first link of the page, past the menu, straight to the content. */
    skip: string;
    /** The menu: its name for a screen reader, and the word on its button on a phone. */
    menu: string;
    /** Over the links to the other languages. */
    languages: string;
    /** The way back to the building, at the top of the page and in the phone's menu. */
    back: string;
    /** The way to the building in 3D, and a line on what that is. */
    immersive: string;
    immersiveLine: string;
    /** The parts of the page, in order, and each one's name in the address (#trabalhos). */
    sections: Record<LightSection, string>;
    anchors: Record<LightSection, string>;
    /** Over the project the building features, the page's spotlight. */
    featured: string;
    /** The call in the corner (to WhatsApp), and the opening's second way on, to the work. */
    talk: string;
    seeWork: string;
    /** Over the opening's headline: who the studio is. */
    kicker: string;
    /** The work made for clients, and the films made for them. */
    work: { title: string; line: string };
    films: { title: string; line: string };
    /** The service pages (components/light/ServicePage): their parts, the way to the work, and over their links. */
    service: { benefits: string; faq: string; others: string; work: string; trail: string; all: string };
    /** A film's length: "1 min 02 s". */
    duration: (seconds: number) => string;
    /** For whoever cannot see a picture: a project on a computer and on a phone, a film's poster. */
    desktop: (title: string) => string;
    phone: (title: string) => string;
    poster: (title: string) => string;
    /** At the foot of the page. */
    top: string;
  };

  /** The switch for the building's sound. */
  sound: {
    label: string;
    on: string;
    off: string;
  };

  /** The switch for the music alone, and the line that credits the recording. */
  music: {
    label: string;
    on: string;
    off: string;
    /** Before the recording's title and author, e.g. "Music:". */
    credit: string;
  };

  /** The Research Lab: its core's name (a name: the same in every language). */
  lab: {
    core: string;
  };

  /** The Media Studio: its main station's name, the Central Audiovisual's panels, gallery and player, the skill's board and panel. */
  studio: {
    suite: string;
    /** Each category of film: its name, what it is for (a line, on its panel) and what it holds (its gallery). */
    categories: Record<"edits" | "apresentacoes" | "comercial" | "social" | "bastidores", { name: string; line: string; about: string }>;
    /** "18 vídeos". */
    count: (films: number) => string;
    /** The facts of a film, in the player. */
    facts: { objective: string; format: string; madeFor: string; posted: string; madeWith: string; date: string; brand: string };
    /** Whether a film has sound, after its shape: "com som". */
    sound: { on: string; off: string };
    platforms: { youtube: string; instagram: string; tiktok: string };
    brands: { milweb: string; gojinho: string };
    /** On a film of the gallery, for whoever cannot see its picture: "Assistir". */
    watch: string;
    back: string;
    /** Puts the film on the room's big screen, the visitor at the editing desk. */
    big: string;
    previous: string;
    next: string;
    /** "2 / 14". */
    position: (at: number, of: number) => string;
    /** The keys of the gallery, and of the player. */
    keys: { gallery: string; player: string };
    flow: string;
    tools: string;
    does: string;
    install: string;
    github: string;
    licence: (licence: string) => string;
  };

  /** The stations of the building (the Research Lab's four, the Media Studio's two): each one's name — a name, the same in every language — and what it does. */
  stations: Record<"development" | "intelligence" | "creative" | "systems" | "creator" | "technology", { name: string; line: string }>;

  /** The cinema of the media floor: its boards, and the bar of whoever sits there watching. */
  film: {
    /** Which film is on, in a line. */
    playing: (title: string) => string;
    /** Over what is on, on the board and the bar: "Now showing". */
    onNow: string;
    /** What a frame is called, before its number. */
    frame: string;
    /** How many films the room has: "6 films". */
    count: (films: number) => string;
    previous: string;
    next: string;
    pause: string;
    play: string;
    /** Getting up: what ends the film. */
    leave: string;
    /** Said of a film that was made without sound. */
    silent: string;
    /** The bar that says how far into the film it is, and moves it. */
    seek: string;
    /** The parts of the programme, by name. */
    sections: { edits: string; apresentacoes: string; comercial: string; social: string; bastidores: string };
    /** What the room is, on the board beside the screen at rest: a title, the words lit after it, a line under them. */
    room: { title: string; highlight: string; sub: string };
    /** Over the far board's timeline of the film on: "Timeline". */
    timeline: string;
    /** How many cuts the film has; a film without one is one take. */
    cuts: (count: number) => string;
    /** The button that opens the whole programme in the bar, and its list's name. */
    programme: string;
    /** Over the name of the skill the films are made with. */
    skill: string;
    /** The link to the skill's repository. */
    skillLink: string;
    /** The keys, in a line: arrows change the film, space holds it, Escape gets up. */
    keys: string;
  };
  /**
   * Project Genesis, in the Lab: a concept being planned, shown in a room of its own beyond the
   * floor's back edge. Nothing of it runs; these are the words of its plate, its door, its stand
   * and its sheet, and the one line Iara says of it when she is there.
   */
  genesis: {
    /** Over the name on the plate: the concept's number, never a floor's. */
    number: string;
    name: string;
    /** Where it stands: planned, not made. */
    status: string;
    /** The sign over the door, before the number: the name alone. */
    sign: string;
    /** The amber band under the sign over the door: care, not danger. */
    caution: string;
    /** On the reader, as the door is let open. */
    granted: string;
    /** The panel on the room's right wall: its title and the three subjects of research it lists (nothing to pick). */
    plan: { title: string; topics: readonly [string, string, string] };
    /** What Iara says, once a visit, as the visitor first comes round the wall. */
    says: string;
    /** The sheet: its question, what it says, and the subjects it may go on to one day. */
    question: string;
    body: string;
    themesTitle: string;
    themes: string;
    /** Its way out, back to the room. */
    close: string;
    /** On a phone, the sheet folds down to its head and opens again. */
    fold: string;
    unfold: string;
    /** The line the text version of the site says of it (the Lab's experiments end with it). */
    note: string;
  };
}
