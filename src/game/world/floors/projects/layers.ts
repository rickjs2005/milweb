import type { Localized } from "@/data/portfolio";

/**
 * The layers a work can be taken into on the bench: only of the works whose own files have them apart (the
 * photograph, what stands in front of it, the page's own text). The rest are compared by their screens.
 */
export interface LayerSet {
  /** From the back to the front. */
  readonly layers: readonly { readonly id: "background" | "subject" | "interface"; /** Its file, or the plain colour the page has there. */ readonly image: string; readonly width: number; readonly clear: boolean }[];
  /** Put together again here, from the work's own files. */
  readonly note: Localized;
}
const file = (name: string) => `/portfolio/stage/${name}.webp`;
const note: Localized = {
  pt: "Reconstrução com os arquivos do próprio projeto.",
  en: "A reconstruction, with the project's own files.",
  es: "Reconstrucción con los archivos del propio proyecto.",
};
export const LAYERS: Readonly<Record<string, LayerSet>> = {
  "kavita-drones": { note, layers: [{ id: "background", image: file("campo-kavita"), width: 1.7, clear: false }, { id: "subject", image: file("recorte-drone"), width: 1.35, clear: true }, { id: "interface", image: file("kavita-drones-resumo"), width: 1.1, clear: false }] },
  terral: { note, layers: [{ id: "background", image: "#4a2a1e", width: 1.7, clear: false }, { id: "subject", image: file("recorte-moedor"), width: 0.62, clear: true }, { id: "interface", image: file("terral-moenda"), width: 1.1, clear: false }] },
  "logistics-demo": { note, layers: [{ id: "background", image: "/portfolio/logistics-demo-2.webp", width: 1.7, clear: false }, { id: "subject", image: file("recorte-conteiner"), width: 0.95, clear: true }, { id: "interface", image: "/portfolio/devices/logistics-demo-desktop.webp", width: 1.1, clear: false }] },
};
export const hasLayers = (slug: string): boolean => slug in LAYERS;
