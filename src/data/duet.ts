import type { Localized } from "./portfolio";

/**
 * The two pages of Kavita side by side on Caio's bench (23 Dec 2026, Rick's brief "Projetos 03", scene 10): the same
 * company, one page to sell a drone and one to say who it is. What is pointed at on each is what its own picture
 * has there, measured on it: where a picture is changed, so is its place here (the test reads the files' shapes).
 */
const l = (pt: string, en: string, es: string): Localized => ({ pt, en, es });

export type Side = "product" | "company";
export const SIDES = ["product", "company"] as const;
export type DuetDevice = "desktop" | "phone";

/** A place on a picture: from its left and its top, in parts of its width and height. */
export interface Place {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface DuetPage {
  readonly side: Side;
  readonly slug: string;
  readonly name: Localized;
  /** What the page is about, said by Sofia once it is the one looked at. */
  readonly chosen: Localized;
  /** The first thing the page lets one do, in the page's own words, and where it is on each device. */
  readonly first: Localized;
  readonly at: Readonly<Record<DuetDevice, Place>>;
}

const device = (slug: string, which: DuetDevice) => `/portfolio/devices/${slug}-${which}.webp`;
export const pictureOf = (page: DuetPage, which: DuetDevice): string => device(page.slug, which);

export const DUET: readonly [DuetPage, DuetPage] = [
  {
    side: "product",
    slug: "kavita-drones",
    name: l("Produto", "Product", "Producto"),
    chosen: l("Aqui, o próximo passo é escolher um equipamento.", "Here, the next step is to choose a machine.", "Aquí, el próximo paso es elegir un equipo."),
    first: l("Pedir orçamento ou ver os modelos", "Ask for a quote, or see the models", "Pedir presupuesto o ver los modelos"),
    at: { desktop: { x0: 0.095, y0: 0.59, x1: 0.365, y1: 0.745 }, phone: { x0: 0.03, y0: 0.435, x1: 0.97, y1: 0.555 } },
  },
  {
    side: "company",
    slug: "kavita-institucional",
    name: l("Empresa", "Company", "Empresa"),
    chosen: l("Aqui, a visita começa pelo campo e pela história da empresa.", "Here, the visit starts with the field and the company's story.", "Aquí, la visita empieza por el campo y la historia de la empresa."),
    first: l("Falar no WhatsApp", "Talk on WhatsApp", "Hablar por WhatsApp"),
    at: { desktop: { x0: 0.43, y0: 0.495, x1: 0.57, y1: 0.57 }, phone: { x0: 0.25, y0: 0.425, x1: 0.75, y1: 0.5 } },
  },
];
export const DUET_SLUGS: readonly string[] = DUET.map((page) => page.slug);
export const pageOf = (side: Side): DuetPage => DUET.find((page) => page.side === side)!;
export const inDuet = (slug: string): boolean => DUET_SLUGS.includes(slug);

/** Which of the two the brass piece is at, along its rail (0: the product, 1: the company), or neither, in between. */
export const sideAt = (at: number): Side | null => (at < 0.36 ? "product" : at > 0.64 ? "company" : null);

/**
 * Where the portfolio's two versions keep the way to the projects (scene 12): the folder on the earlier home, and
 * "Escolher projeto" as one comes out on this floor. Measured on the two pictures, as above.
 */
export const VERSIONS: readonly [Place, Place] = [
  { x0: 0.008, y0: 0.245, x1: 0.075, y1: 0.36 },
  { x0: 0.565, y0: 0.885, x1: 0.7, y1: 0.955 },
];
