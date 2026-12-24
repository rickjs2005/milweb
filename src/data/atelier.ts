import { CLIPS, type Localized, type Work } from "./portfolio";

/**
 * How the atelier presents its sketches (Rick's brief of 21 Dec 2026, "Os projetos do ateliê"): the
 * bench each one is shown on, the drawing on its sheet, and the short question its notebook asks
 * about what it set out to solve. Only that: names, order, count, pictures, status and links are the
 * catalogue's (portfolio.json), which stays the one source. A sketch not named here is still in the
 * room: in the notebook of every sketch (and, given a bench, on a sheet of its own with its picture).
 */

/** The four benches, as one sees them from the lifts: games on the left, stories and archives at the far wall, showcases on the right. */
export const BENCH_IDS = ["games", "stories", "archives", "showcases"] as const;
export type BenchId = (typeof BENCH_IDS)[number];

/** The drawings a sheet can carry (drawings.ts); "print" is a print of the piece's own picture, for any piece without one of its own. */
export type DrawingId =
  | "coffee"
  | "corner"
  | "chart"
  | "bestiary"
  | "buildings"
  | "globes"
  | "album"
  | "ticket"
  | "map"
  | "box"
  | "lens"
  | "print";

/** The illustrations of the room (atelier/art.ts), by what they show; "arara" is the notebook of every sketch's. */
export type ArtId = "estadio" | "navio" | "caixa" | "orbita" | "dragao" | "nova-york" | "trofeu" | "mundos" | "cidade" | "cafe" | "atlas" | "arara";

export interface Presentation {
  readonly bench: BenchId;
  /** The room's own drawing of it: what its sheet carries while its illustration has not come, or never does. */
  readonly drawing: DrawingId;
  /** Its illustration; a sketch with none keeps the drawing. */
  readonly art?: ArtId;
  /** What the piece set out to solve, asked in a line: its records' own matter (highlights, summary, tagline). */
  readonly question: Localized;
}

export const PRESENTATION: Readonly<Record<string, Presentation>> = {
  "imperio-cafe": {
    bench: "games",
    drawing: "coffee",
    art: "cafe",
    question: {
      pt: "Como simular uma safra de café inteira num celular?",
      en: "How do you simulate a whole coffee harvest on a phone?",
      es: "¿Cómo simular una cosecha de café entera en un móvil?",
    },
  },
  "panico-de-estado": {
    bench: "games",
    drawing: "corner",
    art: "cidade",
    question: {
      pt: "Como fazer cada escolha deixar marca na cidade?",
      en: "How do you make every choice leave its mark on the city?",
      es: "¿Cómo hacer que cada elección deje huella en la ciudad?",
    },
  },
  "one-piece": {
    bench: "stories",
    drawing: "chart",
    art: "navio",
    question: {
      pt: "Como contar uma saga no ritmo do scroll?",
      en: "How do you tell a saga at the pace of the scroll?",
      es: "¿Cómo contar una saga al ritmo del scroll?",
    },
  },
  "age-of-dragons": {
    bench: "stories",
    drawing: "bestiary",
    art: "dragao",
    question: {
      pt: "Como mostrar dragões sem usar nenhuma imagem oficial?",
      en: "How do you show dragons without a single official image?",
      es: "¿Cómo mostrar dragones sin usar ninguna imagen oficial?",
    },
  },
  "spiderman-bnd": {
    bench: "stories",
    drawing: "buildings",
    art: "nova-york",
    question: {
      pt: "Como transformar o scroll em uma queda sobre Nova York?",
      en: "How do you turn the scroll into a fall over New York?",
      es: "¿Cómo convertir el scroll en una caída sobre Nueva York?",
    },
  },
  "vingadores-doutor-destino": {
    bench: "stories",
    drawing: "globes",
    art: "mundos",
    question: {
      pt: "Como traduzir um filme num conceito visual próprio?",
      en: "How do you turn a film into a visual concept of your own?",
      es: "¿Cómo traducir una película en un concepto visual propio?",
    },
  },
  "as-copas": {
    bench: "archives",
    drawing: "album",
    art: "estadio",
    question: {
      pt: "Como gerar estádios em 3D sem importar nenhum modelo?",
      en: "How do you build stadiums in 3D without importing a single model?",
      es: "¿Cómo generar estadios en 3D sin importar ningún modelo?",
    },
  },
  "real-madrid-legacy": {
    bench: "archives",
    drawing: "ticket",
    art: "trofeu",
    question: {
      pt: "Como contar a história de um clube só com o scroll?",
      en: "How do you tell a club's history with nothing but the scroll?",
      es: "¿Cómo contar la historia de un club solo con el scroll?",
    },
  },
  "atlas-politico": {
    bench: "archives",
    drawing: "map",
    art: "atlas",
    question: {
      pt: "Como mostrar duas trajetórias com o mesmo tratamento?",
      en: "How do you show two careers with the very same treatment?",
      es: "¿Cómo mostrar dos trayectorias con el mismo trato?",
    },
  },
  akatsuki: {
    bench: "showcases",
    drawing: "box",
    art: "caixa",
    question: {
      pt: "Como mudar a loja de universo com um único shader?",
      en: "How do you move a shop between two worlds with a single shader?",
      es: "¿Cómo cambiar la tienda de universo con un único shader?",
    },
  },
  "nexus-geek": {
    bench: "showcases",
    drawing: "lens",
    art: "orbita",
    question: {
      pt: "Como fazer a luz se curvar no navegador?",
      en: "How do you make light bend in the browser?",
      es: "¿Cómo hacer que la luz se curve en el navegador?",
    },
  },
};

/** A title in its two parts, where it has two ("Spider-Man: Brand New Day"): the name, and what it says after it. */
export function titleParts(title: string): readonly [string, string | null] {
  const parts = /^(.+?)(?::\s+|\s+[—–·]\s+)(.+)$/.exec(title);
  return parts ? [parts[1]!, parts[2]!] : [title, null];
}

/**
 * What the notebook offers to do last, as the catalogue has it — never more: play a game that can be
 * played, open a piece that is online, watch a film that shows it, or look through its study (its
 * own pictures and notes); or nothing, when it has none of these.
 */
export type DraftAction = "play" | "open" | "demo" | "study" | null;

export function draftAction(work: Work, presentation: Presentation | undefined = PRESENTATION[work.slug]): DraftAction {
  if (work.live) return presentation?.bench === "games" ? "play" : "open";
  if (CLIPS.some((clip) => work.films.includes(clip.slug) && clip.video)) return "demo";
  if (work.image || work.gallery.length > 0) return "study";
  return null;
}
