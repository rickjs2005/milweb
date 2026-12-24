/**
 * What each floor shows, in the order it hangs on the wall. A slug is a project of the light
 * site (projetos/milweb) or, where the light site has no page for it, a piece of extras.ts.
 * Read by the content sync (sync.mts) and by the device captures (devices.mts).
 *
 * On the Projects floor the order is the order of the bays (`bays` in floors.json says how many
 * of the list each bay takes): highlights, tourism, shops, systems, services, brands, more.
 * Rick chose which pieces hang where on 2 Dec 2026, and that Terral is the highlight.
 */
export const FLOORS = {
  projects: [
    // highlights: the one that faces the lifts, and two pieces made for clients
    "terral", "kavita-drones", "mabrouk-zanzibar",
    // tourism
    "debby-tour", "ace-diving-miami", "legends-of-hollywood-tours", "serengeti-wildlife-safaris",
    // shops
    "samira-store", "rjjstore", "rjs-laticinios", "loja-joias",
    // systems, and the CRM
    "millead", "inkvision", "ecommerce-do-agro", "ecoa",
    // services
    "alva-odontologia", "atelier-vertex", "lumen-architecture", "logistics-demo",
    // brands
    "aurex-timepieces", "aurex-motors", "rockverse", "milweb",
    // more
    "kavita-institucional", "said-zanzibar", "loja-de-iphone", "loja-iphone",
  ],
  // Concepts and studies: nobody ordered these. Fans' pieces first, then his own.
  sketches: [
    "as-copas", "one-piece", "akatsuki", "nexus-geek", "age-of-dragons", "spiderman-bnd", "real-madrid-legacy",
    "vingadores-doutor-destino", "panico-de-estado", "imperio-cafe", "atlas-politico",
  ],
  // Experiments and other technologies, one on each bench of the workshop. Rick chose them on
  // 3 Dec 2026 (74, 80, 39, 28, 64 of the numbered list, and the film stays): nothing here hangs
  // on another floor. The film came from the sketch room at his word (2 Dec 2026): a film that
  // runs in a browser is an experiment, not a sketch. What left: Aurex Motors, Lumen, ECOA and
  // the Logistics Demo, which hang on the Projects floor, and Milsaca. Since the Lab became the
  // Research Lab (3 Dec 2026, night: four stations, see floors.json `stations`), they are in the
  // order of the stations' screens: Development (the interview academy, an application),
  // Intelligence (the company of agents, the clone), Creative Engineering (the ray-traced black
  // hole, the film the scroll plays), Systems (MilClip, a pipeline of services).
  lab: ["llm-interview-academy", "my-company-ai", "rick-clone", "buraco-negro", "vorcaro-film", "milclip"],
} as const;

/**
 * The piece the Projects floor shows in front of the lifts, as its featured project: a plate
 * beside its screen, its film on the screen for whoever stops there (15 Dec 2026, the pilot of
 * the 3D Projects Experience Rick approved). The sync hangs it first, wherever it is in the list:
 * to feature another piece is to change this name and run the sync, not to touch the building.
 */
export const FEATURED = "terral";

/**
 * The films of the media floor that show a piece of the Projects floor, the site filmed whole
 * first: the project's presentation plays them. Each is a film the room already has (films.ts
 * or the light site's lab): nothing is copied.
 */
export const PROJECT_FILMS: Readonly<Record<string, readonly string[]>> = {
  terral: ["terral-filme"],
  "kavita-drones": ["kavita-drones-filme", "kavita-comercial", "kavita-mineiro"],
  "kavita-institucional": ["kavita-institucional-filme"],
  "atelier-vertex": ["atelier-vertex-filme"],
  "aurex-timepieces": ["aurex-timepieces-filme"],
  "aurex-motors": ["aurex-motors-filme"],
  rockverse: ["rockverse-filme"],
  "loja-de-iphone": ["iphone-vinheta"],
  // Its own film (22 Dec 2026): it shows this shop and its back office, not the Premium one it had been put with.
  "loja-iphone": ["loja-iphone-filme"],
  milweb: ["fala-comigo"],
  // 21 Dec 2026: the sketch room's pieces, each filmed for a minute from its site running locally.
  "imperio-cafe": ["imperio-cafe-60s"],
  "panico-de-estado": ["panico-de-estado-60s"],
  "one-piece": ["one-piece-60s"],
  "age-of-dragons": ["age-of-dragons-60s"],
  "spiderman-bnd": ["spiderman-bnd-60s"],
  "vingadores-doutor-destino": ["vingadores-60s"],
  "as-copas": ["as-copas-60s"],
  "real-madrid-legacy": ["real-madrid-60s"],
  "atlas-politico": ["atlas-politico-60s"],
  akatsuki: ["akatsuki-60s"],
  "nexus-geek": ["nexus-geek-60s"],
};

/**
 * Where the poster of a film of the media floor comes from, where it is not the light site's
 * own: a frame of the film, this far into it (a fraction of its length). The light site's
 * poster for these two is the film's first instant — a scatter of points, a blur of blue — and
 * says nothing from across a room; these frames are the film's own, where it shows what it is
 * about (the dashboard the light becomes, the site on its devices) and the phone in its ring of
 * light.
 */
export const FILM_POSTERS: Readonly<Record<string, number>> = { explosion: 0.58, reel: 0.75, unveil: 0.58 };

/**
 * The pieces that are a fan's or an independent concept about somebody else's brand, film or
 * club: the wall and the panel say so. (The light site has no field for it; the repositories of
 * the pieces in extras.ts say it themselves.)
 */
export const UNOFFICIAL = new Set(["as-copas", "one-piece", "akatsuki", "nexus-geek", "age-of-dragons", "rockverse"]);
