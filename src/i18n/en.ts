import type { Dictionary } from "./types";

// Said on the loading screen and again on the screens after it: written once.
const tag = "MW — HQ / 001";
const lightSite = "Light site";

export const en: Dictionary = {
  loading: {
    tag,
    lightSite,
    languages: "Language",
    loading: "Loading the headquarters",
    ready: "The headquarters is ready",
    preparing: "Preparing",
    downloading: (received, total) => `Downloading the building · ${received} of ${total} MB`,
    raising: "Raising the building",
    compiling: "Preparing the materials",
    reflecting: "Capturing the reflections",
    done: "Everything is in place. Come in.",
    enter: "Enter",
    progress: "Loading the headquarters",
    slow: "This browser is drawing without the graphics card: the headquarters will run slowly. The light site shows the same work at once.",
  },
  noscript: {
    before: "MilWeb Headquarters is an interactive 3D building and needs JavaScript to run. The same studio is one click away at",
    after: ".",
  },
  meta: {
    title: "MilWeb Headquarters",
    description: "Walk into MilWeb's headquarters: an explorable 3D building where the studio's projects, laboratory and founder live.",
  },

  brand: {
    place: "Headquarters",
    tag,
    lightSite,
  },
  scene: {
    label: "Real-time 3D view of the MilWeb headquarters",
  },

  select: {
    stage: "Prototype · Stage 03",
    stageName: "Player",
    title: "Choose who walks in",
    start: "Enter the headquarters",
    tour: "Views of the building",
    provisional:
      "Provisional cast: stand-in models, not final art. The studio’s own characters replace them later.",
    name: {
      label: "What should we call you?",
      placeholder: "Your name",
      hint: "Optional. It stays in this browser: it is what the reception will call you.",
    },
  },
  characters: {
    rafa: { line: "Light T-shirt, dark jeans, orange trainers." },
    nina: { line: "Dark top, light trousers, orange shoes." },
  },

  zones: {
    grounds: "Grounds",
    plaza: "Plaza",
    stairs: "Stairs",
    terrace: "Terrace",
    portal: "Portal",
    reception: "Reception",
    lift: "Lift",
    projects: "Projects",
    media: "Media",
    sketches: "Sketch room",
    lab: "Lab",
    office: "Office",
  },
  menu: {
    open: "Menu",
    character: "Character",
    provisional: "Stand-in model, not final art.",
    change: "Change character",
    controls: "Controls",
    floors: "Go straight to a floor",
    networks: "Networks",
    visitor: (name, character) => `${name}, as ${character}`,
  },
  controls: {
    actions: {
      move: "move",
      run: "run",
      look: "look and turn",
      zoom: "closer / further",
      use: "use",
      sound: "sound",
    },
    keyboard: {
      move: "W A S D",
      run: "Shift",
      look: "Mouse",
      zoom: "Scroll",
      use: "E",
      sound: "M",
    },
    touch: {
      move: "Stick",
      run: "Stick to the rim",
      look: "Drag the scene",
      use: "Use button",
    },
    stick: "Movement stick: drag to walk, push to the rim to run",
    pointer: {
      free: "Click the scene to turn with the mouse",
      held: "Esc frees the cursor",
    },
  },

  graphics: {
    open: "Graphics",
    title: "Graphics quality",
    options: {
      auto: { label: "Automatic", note: "fits this device" },
      low: { label: "Low", note: "reduced resolution" },
      medium: { label: "Medium", note: "plaza reflections" },
      high: { label: "High", note: "full resolution" },
    },
    tiers: { low: "low", medium: "medium", high: "high" },
    running: (tier) => `running ${tier}`,
    override: (tier) => `URL override: ${tier}`,
    stats: (fps, pixelRatio) => `${fps === null ? "measuring" : `${fps} fps`} · ${pixelRatio}× pixels`,
  },

  tour: {
    title: "Views of the building",
    back: "Back",
    views: "Views of the exterior",
    previous: "Previous view",
    next: "Next view",
  },
  shots: {
    approach: { title: "Approach", note: "The axis of the plaza, from where a visitor arrives" },
    threshold: { title: "Threshold", note: "Up the steps to the steel vestibule; the doors answer" },
    terrace: { title: "Under the arch", note: "Along the terrace, with the leaning stone overhead and the lobby beside" },
    signage: { title: "The name", note: "Halo-lit lettering on the stone wall, and the wing climbing behind it" },
    monolith: { title: "The three masses", note: "The wing, the arch and the slab, from the corner of the plaza" },
  },

  error: {
    label: "Something went wrong",
    headline: {
      asset: "The building did not arrive.",
      renderer: "The scene stopped.",
      "context-lost": "The graphics card dropped the scene.",
    },
    reason: {
      building: "Could not load the building model.",
      lighting: "Could not load the baked lighting.",
      character: "Could not load the character model.",
      world: "The world could not be put together.",
      warmup: "The building loaded, but the graphics card could not prepare it.",
      crash: "The 3D scene stopped unexpectedly.",
      memory: "The browser reclaimed the graphics memory. Reloading the scene brings it back.",
    },
    retry: "Try again",
  },
  fallback: {
    message:
      "This browser cannot draw the 3D building: WebGL 2 is switched off or unavailable on this device. The studio’s work is all on the light site.",
    open: "Open the light site",
    tip: "Tip — enable hardware acceleration and reload",
  },
  notFound: {
    title: "Floor not found",
    label: "Error 404",
    message: "This floor is not on the plans. The address may have changed, or it was never built.",
    back: "Back to the entrance",
    home: "MilWeb Headquarters — back to the entrance",
    studio: "MilWeb — creative technology studio",
  },
  interact: {
    key: "E",
    button: "Use",
    prompts: {
      lift: "Choose a floor",
      reception: "Talk to reception",
      memorial: "Read the words",
      exhibit: "See this project",
      clip: "Play this film",
      contact: "Talk to Rick",
      social: "Open",
    },
    stopFilm: "Stop the film",
    close: "Close",
  },
  floors: {
    projects: { name: "Projects", line: "Commercial sites, landing pages and the studio's own CRM." },
    media: { name: "Media", line: "Films Rick wrote and produced in code, frame by frame." },
    sketches: { name: "Sketch room", line: "Concepts and studies: ideas taken all the way with no client asking." },
    lab: { name: "Lab", line: "Experiments and unusual technology." },
    office: { name: "Office", line: "Rick's desk. A project starts here: with a conversation." },
  },
  lift: {
    title: "Which floor?",
    ground: "Ground floor",
    groundLine: "Reception, the memorial and the plaza.",
    here: "you are here",
    level: (number) => `Floor ${number}`,
    groundMark: "G",
    up: "Going up",
    down: "Going down",
    failed: "The floor did not load. Check your connection and try again.",
  },
  walls: {
    concept: "Unofficial concept",
    client: "Real client",
    idle: "Choose a film on the walls",
  },
  memorial: {
    title: "Memorial",
    quote:
      "I think everybody in this country should learn how to program a computer, should learn a computer language, because it teaches you how to think.",
    original: null,
    author: "Steve Jobs",
    source: "Interview with Robert X. Cringely, 1995",
    note: "Said in 1995, in an interview Robert X. Cringely recorded for the TV series “Triumph of the Nerds”, released in full years later as “Steve Jobs: The Lost Interview”.",
  },
  sentences: {
    turing: {
      quote: "We can only see a short distance ahead, but we can see plenty there that needs to be done.",
      original: null,
      author: "Alan Turing",
      source: "“Computing Machinery and Intelligence”, 1950",
      note: "The closing sentence of “Computing Machinery and Intelligence”, published in the journal Mind in October 1950: the paper that proposed the imitation game, now called the Turing test.",
    },
    ng: {
      quote:
        "Just as electricity transformed almost everything 100 years ago, today I actually have a hard time thinking of an industry that I don’t think AI will transform in the next several years.",
      original: null,
      author: "Andrew Ng",
      source: "Stanford Graduate School of Business, 2017",
      note: "Said in a talk to the Stanford Graduate School of Business community and published by the school on 11 March 2017, in “Andrew Ng: Why AI Is the New Electricity”.",
    },
    huang: {
      quote: "You’re not going to lose your job to an AI, but you’re going to lose your job to someone who uses AI.",
      original: null,
      author: "Jensen Huang",
      source: "Milken Institute Global Conference, 2025",
      note: "Said by Jensen Huang, founder and CEO of Nvidia, at the Milken Institute Global Conference on 6 May 2025.",
    },
  },
  reception: {
    title: "Reception",
    greeting: (name, visitor) =>
      `${visitor ? `Welcome to MilWeb, ${visitor}.` : "Welcome to MilWeb."} I'm ${name}. Each floor keeps a part of Rick's work.`,
    hello: (name, visitor) => `${visitor ? `Hello, ${visitor}!` : "Hello!"} I'm ${name}. Come up to the desk and I'll show you the building.`,
    directory: "What is on each floor",
    way: "The lifts are on your right as you come in. Inside the cabin, just choose a floor.",
  },
  exhibit: {
    problem: "The problem",
    result: "What was delivered",
    stack: "Technology",
    visit: "Open the site",
    caseStudy: "Read the full case on the light site",
    concept: "An unofficial concept study: self-initiated, not affiliated with the brand's owners.",
    client: (name) => `Client: ${name}`,
    unnamedClient: "Client work",
  },
  contact: {
    title: "Talk to Rick",
    lead: "Say what your business needs. The answer comes from Rick himself, with a written proposal.",
    whatsapp: "Chat on WhatsApp",
    message: (visitor) =>
      `Hi Rick! ${visitor ? `My name is ${visitor}. ` : ""}I came from the MilWeb headquarters and would like to talk about a project.`,
    email: "Write an e-mail",
    linkedin: "LinkedIn",
    github: "GitHub",
    delivers: "What MilWeb delivers",
  },
  index: {
    title: "What is in the building",
    intro: "This page is a 3D building to walk through. Everything it shows is also here as text, floor by floor.",
    light: "See the site without 3D",
    watch: "Watch the film",
  },
  social: {
    networks: {
      github: { name: "GitHub", lead: "Explore my code.", line: "Projects, repositories and experiments.", action: "Open profile" },
      youtube: { name: "YouTube", lead: "Watch the channel.", line: "Films made in code, frame by frame.", action: "Open channel" },
      instagram: { name: "Instagram", lead: "Follow the studio.", line: "Delivered projects and work in progress.", action: "Open profile" },
      whatsapp: {
        name: "WhatsApp",
        lead: "Talk to Rick directly.",
        line: "Say what your business needs. He answers himself.",
        action: "Start a conversation",
      },
      linkedin: { name: "LinkedIn", lead: "See the path so far.", line: "Experience, education and professional contact.", action: "Open profile" },
    },
    soon: "Address on its way",
    newTab: "opens in another tab",
  },
  host: {
    hello: (visitor) => `${visitor ? `Hello, ${visitor}!` : "Hello!"} I'm Rick. Come up to the desk: a project starts with a conversation.`,
  },
  sound: { label: "Sound", on: "on", off: "off" },
  film: {
    playing: (title) => `Now showing: ${title}`,
  },
};
