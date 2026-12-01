import { describe, expect, it } from "vitest";
import { LOBBY, MONOGRAM, PLANES, SILHOUETTE, VIEW, WING_GLASS, lengthOf, pathOf, planeProgress, pointAlong } from "@/components/interface/loading/outline";
import { HQ } from "@/game/world/layout";
import { SKYLINE } from "@/game/world/layout/massing";
import { activity, describeActivity, DICTIONARIES } from "@/i18n";
import { HTML_LANG, LOCALES, PREFIX, isLocale } from "@/i18n/config";

describe("the drawing of the headquarters", () => {
  it("stands on the ground at both ends and stays inside its frame", () => {
    expect(SILHOUETTE[0]![1]).toBe(VIEW.ground);
    expect(SILHOUETTE.at(-1)![1]).toBe(VIEW.ground);
    for (const [x, y] of [...SILHOUETTE, ...PLANES.flat(), ...MONOGRAM, ...LOBBY, ...WING_GLASS]) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(VIEW.width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThanOrEqual(VIEW.ground);
    }
    // Centred: as much margin on the left as on the right.
    const xs = SILHOUETTE.map(([x]) => x);
    expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(VIEW.width, 6);
  });

  it("is the building itself: the same outline the layout gives the Blender build", () => {
    // One point of the drawing per point of the skyline, in the same order, to one scale.
    expect(SILHOUETTE).toHaveLength(SKYLINE.length);
    const scale = (SILHOUETTE.at(-1)![0] - SILHOUETTE[0]![0]) / (SKYLINE.at(-1)![0] - SKYLINE[0]![0]);
    SKYLINE.forEach(([x, y], index) => {
      expect(SILHOUETTE[index]![0]).toBeCloseTo(VIEW.width / 2 + x * scale, 6);
      expect(SILHOUETTE[index]![1]).toBeCloseTo(VIEW.ground - y * scale, 6);
    });
    // The wing's apex on the left, the arch's in the middle, the slab's summit highest, on the right.
    const height = ([, y]: readonly [number, number]) => VIEW.ground - y;
    const summit = SILHOUETTE.reduce((best, point) => (height(point) > height(best) ? point : best));
    expect(summit[0]).toBeGreaterThan(VIEW.width / 2);
    expect(height(summit)).toBeCloseTo(HQ.facade.top * scale, 6);
    // The light never doubles back: the pen travels left to right.
    for (let i = 1; i < SILHOUETTE.length; i += 1) expect(SILHOUETTE[i]![0]).toBeGreaterThanOrEqual(SILHOUETTE[i - 1]![0] - 1e-9);
    // The monogram is drawn where the slab carries it.
    expect(MONOGRAM).toHaveLength(HQ.monogram.path.length);
    const across = MONOGRAM.map(([x]) => x);
    expect((Math.min(...across) + Math.max(...across)) / 2).toBeCloseTo(VIEW.width / 2 + HQ.monogram.centerX * scale, 6);
  });

  it("puts the pen where the progress says", () => {
    expect(pointAlong(SILHOUETTE, 0)).toEqual(SILHOUETTE[0]);
    expect(pointAlong(SILHOUETTE, 1)).toEqual(SILHOUETTE.at(-1));
    expect(pointAlong(SILHOUETTE, 7)).toEqual(SILHOUETTE.at(-1));
    // Half-way along a two-point line is its middle.
    expect(pointAlong([[0, 0], [10, 0]], 0.5)).toEqual([5, 0]);
    // The pen only ever moves forwards along the outline.
    let travelled = 0;
    let previous = pointAlong(SILHOUETTE, 0);
    for (let step = 1; step <= 200; step += 1) {
      const next = pointAlong(SILHOUETTE, step / 200);
      travelled += Math.hypot(next[0] - previous[0], next[1] - previous[1]);
      previous = next;
    }
    // Sampled, it cuts the corners a little: never longer than the outline, and within one per cent of it.
    expect(travelled).toBeLessThanOrEqual(lengthOf(SILHOUETTE) + 1e-6);
    expect(travelled).toBeGreaterThan(lengthOf(SILHOUETTE) * 0.99);
    expect(pathOf([[1, 2], [3, 4]], true)).toBe("M1.0,2.0 L3.0,4.0 Z");
  });

  it("brings the planes in one after another, all of them by the end", () => {
    for (let index = 0; index < PLANES.length; index += 1) {
      expect(planeProgress(index, 0)).toBe(0);
      expect(planeProgress(index, 1)).toBe(1);
      if (index > 0) expect(planeProgress(index, 0.5)).toBeLessThan(planeProgress(index - 1, 0.5) + 1e-9);
    }
    expect(planeProgress(0, 0.29)).toBe(0);
    expect(planeProgress(PLANES.length - 1, 0.97)).toBeGreaterThan(0.9);
  });
});

describe("the three languages", () => {
  it("are Portuguese at the root, English and Spanish under a prefix, as on the light site", () => {
    expect(LOCALES).toEqual(["pt", "en", "es"]);
    expect(PREFIX).toEqual({ pt: "", en: "/en", es: "/es" });
    expect(HTML_LANG).toEqual({ pt: "pt-BR", en: "en", es: "es" });
    expect(isLocale("es")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });

  it("say every text in all three, and never the same sentence as English by accident", () => {
    const keys = (value: object) => Object.keys(value).sort();
    for (const locale of LOCALES) {
      const words = DICTIONARIES[locale];
      expect(keys(words)).toEqual(keys(DICTIONARIES.pt));
      expect(keys(words.loading)).toEqual(keys(DICTIONARIES.pt.loading));
      for (const value of Object.values(words.loading)) {
        const text = typeof value === "function" ? value("1", "2") : value;
        expect(text.trim().length).toBeGreaterThan(1);
      }
    }
    // No decorative English in the Portuguese or the Spanish version.
    for (const locale of ["pt", "es"] as const) {
      for (const key of ["loading", "ready", "done", "raising", "compiling", "reflecting", "lightSite"] as const) {
        expect(DICTIONARIES[locale].loading[key], `${locale}.${key}`).not.toBe(DICTIONARIES.en.loading[key]);
      }
    }
  });

  it("describe what the loader is doing, with numbers written as the language writes them", () => {
    const code = activity.download(0.8 * 1_048_576, 1.3 * 1_048_576);
    expect(code).toBe("download:0.8:1.3");
    expect(describeActivity(code, "pt")).toBe("Baixando o prédio · 0,8 de 1,3 MB");
    expect(describeActivity(code, "en")).toBe("Downloading the building · 0.8 of 1.3 MB");
    expect(describeActivity(code, "es")).toBe("Descargando el edificio · 0,8 de 1,3 MB");
    expect(describeActivity(activity.raise, "pt")).toBe("Erguendo o prédio");
    expect(describeActivity(activity.reflect, "es")).toBe("Capturando los reflejos");
    // A code nobody knows is not shown raw.
    expect(describeActivity("something-new", "pt")).toBe("Preparando");
  });
});
