import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Mesh, Vector3, type BufferGeometry, type MeshStandardMaterial, type Texture } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookLeaf, LEAVES, StudioBookPanel, type Leaf } from "@/components/interface/play/StudioBook";
import { HQ } from "@/game/world/layout";
import layout from "@/game/world/layout/hq-layout.json";
import { elevation, frame, onPaper, opened, trayBoxes, volume, type Stroke } from "@/game/world/layout/drawing";
import { ARCH_LEFT, ARCH_OPENING, ARCH_RIGHT, DEPTH, INNER_LINES, insideOutline, MONOGRAM, SKYLINE, SLAB, WING, WING_GLASS, type Point2 } from "@/game/world/layout/massing";
import { CUT } from "@/game/world/lobby/cutaway/plan";
import { OpenBook } from "@/game/world/lobby/OpenBook";
import { REFLECTIONS } from "@/game/world/lobby/sentences";
import { FLOORS } from "@/game/world/places";
import { INK } from "@/game/world/text";
import { DICTIONARIES } from "@/i18n";
import type { BookWords } from "@/i18n/book/types";
import { LOCALES } from "@/i18n/config";
import { LocaleProvider } from "@/i18n/LocaleProvider";

const DRAWINGS = { elevation, volume, opened } as const;
const { arch } = HQ;
const sides = <P>(outline: readonly P[]): [P, P][] => outline.map((corner, index) => [corner, outline[(index + 1) % outline.length]!]);

/** How far a point is from the nearest side of an outline. */
function toEdge(outline: readonly Point2[], [x, y]: Point2): number {
  return Math.min(
    ...sides(outline).map(([[ax, ay], [bx, by]]) => {
      const [dx, dy] = [bx - ax, by - ay];
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(x - ax - dx * t, y - ay - dy * t);
    }),
  );
}
/** Inside an outline, and not merely on the line of it. */
const wellInside = (outline: readonly Point2[], point: Point2) => insideOutline(outline, ...point) && toEdge(outline, point) > 0.03;

/** Points all along a stroke, a hand apart, each with the way the pencil is going there. */
function* along({ points }: Stroke): Generator<{ readonly at: Point2; readonly way: Point2 }> {
  for (let index = 1; index < points.length; index += 1) {
    const [[ax, ay], [bx, by]] = [points[index - 1]!, points[index]!];
    const long = Math.hypot(bx - ax, by - ay);
    const way: Point2 = [(bx - ax) / long, (by - ay) / long];
    for (let s = 0.02; s < long; s += 0.1) yield { at: [ax + way[0] * s, ay + way[1] * s], way };
  }
}

describe("the drawings of the notebook", () => {
  it("begin with the very line of the loading screen: the outline, what is inside it, and the letters", () => {
    const strokes = elevation();
    const has = (points: readonly Point2[], name: string) => strokes.some((stroke) => stroke.name === name && stroke.points === points);
    expect(has(SKYLINE, "outline")).toBe(true);
    expect(has(MONOGRAM, "monogram")).toBe(true);
    for (const line of INNER_LINES) expect(strokes.some((stroke) => stroke.points === line)).toBe(true);
    expect(has(INNER_LINES[3]!, "wing") && has(INNER_LINES[4]!, "porch")).toBe(true);
  });

  it("have the corners of the three masses, each as far forward as it stands, in the other two", () => {
    for (const drawing of [volume, opened]) {
      const points = drawing().flatMap((stroke) => stroke.points);
      const drawn = (corner: Point2, z: number) => {
        const [x, y] = onPaper([...corner, z]);
        return points.some(([px, py]) => Math.hypot(px - x, py - y) < 1e-6);
      };
      // The peak of the arch, in front and at the back; the wing's; the slab's.
      for (const z of [DEPTH.archFront, HQ.reception.model.cut]) expect(drawn(ARCH_LEFT[3]!, z), `arch ${z}`).toBe(true);
      for (const z of [DEPTH.wingFront, HQ.reception.model.cut]) expect(drawn(WING[3]!, z), `wing ${z}`).toBe(true);
      for (const z of [DEPTH.slabFront, HQ.reception.model.cut]) expect(drawn(SLAB[3]!, z), `slab ${z}`).toBe(true);
      expect(drawn(MONOGRAM[0]!, DEPTH.slabFront) && drawn(MONOGRAM.at(-1)!, DEPTH.slabFront)).toBe(true);
    }
  });

  it("change with the file of measures, and with nothing else", async () => {
    vi.resetModules();
    const raised = 1.8;
    vi.doMock("@/game/world/layout/hq-layout.json", () => ({ default: { ...layout, slab: { ...layout.slab, summitY: layout.slab.summitY + raised }, facade: { ...layout.facade, top: layout.facade.top + raised } } }));
    const other = await import("@/game/world/layout/drawing");
    const top = (strokes: readonly Stroke[]) => Math.max(...strokes.flatMap((stroke) => stroke.points.map(([, y]) => y)));
    for (const name of ["elevation", "volume", "opened"] as const) {
      expect(other[name], name).not.toBe(DRAWINGS[name]);
      expect(top(other[name]()) - top(DRAWINGS[name]()), name).toBeCloseTo(raised, 6);
    }
    vi.doUnmock("@/game/world/layout/hq-layout.json");
    vi.resetModules();
  });

  it("fit one frame, the same for the three, and have no line without a length nor a point that is nowhere", () => {
    const { x0, x1, y0, y1 } = frame();
    for (const [name, drawing] of Object.entries(DRAWINGS)) {
      expect(drawing().length, name).toBeGreaterThan(5);
      // Asked for again, it is the same drawing: nothing is worked out twice.
      expect(drawing()).toBe(drawing());
      for (const { points, weight } of drawing()) {
        expect(weight).toBeGreaterThan(0);
        expect(points.length).toBeGreaterThan(1);
        points.forEach(([x, y], index) => {
          expect(Number.isFinite(x) && Number.isFinite(y), name).toBe(true);
          expect(x > x0 && x < x1 && y > y0 && y < y1, `${name} ${x}, ${y}`).toBe(true);
          if (index > 0) expect(Math.hypot(x - points[index - 1]![0], y - points[index - 1]![1]), name).toBeGreaterThan(0.01);
        });
      }
    }
    // Wide, as a page across a phone wants it, and with the building filling most of it.
    expect((x1 - x0) / (y1 - y0)).toBeGreaterThan(1.5);
    expect((2 * HQ.facade.halfWidth) / (x1 - x0)).toBeGreaterThan(0.8);
  });

  it("show nothing in the volume through what stands before it", () => {
    const at = (outline: readonly Point2[], z: number) => outline.map((corner) => onPaper([...corner, z]));
    const slabs = [ARCH_LEFT, ARCH_RIGHT].map((outline) => at(outline, DEPTH.archFront));
    const [wingWest, , wingEast, wingApex, wingTip] = WING as readonly [Point2, Point2, Point2, Point2, Point2];
    const eave = at([wingWest, WING_GLASS[3]!, WING_GLASS[2]!, wingEast, wingApex, wingTip], DEPTH.wingFront);
    const slab = at(SLAB, DEPTH.slabFront);
    const lean = [SLAB[4]![0] - SLAB[0]![0], SLAB[4]![1] - SLAB[0]![1]] as const;
    let looked = 0;
    for (const stroke of volume()) {
      for (const { at: point, way } of along(stroke)) {
        looked += 1;
        const where = `${stroke.name} ${point.map((value) => value.toFixed(2))}`;
        // The pale stone of the arch is before everything, and nothing is drawn on it.
        for (const outline of slabs) expect(wellInside(outline, point), where).toBe(false);
        // The eave of the wing has only the arch before it.
        if (stroke.name !== "arch") expect(wellInside(eave, point), where).toBe(false);
        // On the slab: the letters, and shading that leans as it does; never a roof's, nor an edge from behind it.
        if (wellInside(slab, point) && stroke.name !== "arch") {
          expect(["monogram", "shade"], where).toContain(stroke.name);
          if (stroke.name === "shade") expect(Math.abs(way[0] * lean[1] - way[1] * lean[0]) / Math.hypot(...lean), where).toBeLessThan(1e-6);
        }
      }
    }
    expect(looked).toBeGreaterThan(3000);
  });

  it("draw what would be hidden in a wireframe not at all, and what is only half hidden as far as it is seen", () => {
    // The foot of the slab goes in behind the arch: on the paper it begins where the arch's outer edge leaves it.
    const foot = volume().filter(({ name }) => name === "slab").flatMap(({ points }) => sides(points).slice(0, -1)).filter(([a, b]) => Math.abs(a[1] - b[1]) < 1e-9 && Math.abs(a[1] - onPaper([0, HQ.podium.height, DEPTH.slabFront])[1]) < 1e-9);
    expect(foot).toHaveLength(1);
    const xs = foot[0]!.map(([x]) => x);
    expect(Math.min(...xs)).toBeGreaterThan(onPaper([HQ.slab.footX, 0, DEPTH.slabFront])[0] + 0.5);
    expect(Math.max(...xs)).toBeCloseTo(onPaper([HQ.slab.east, 0, DEPTH.slabFront])[0], 6);
    // Through the glass of the lobby one does not see the storeys of the wing, which are on the other side of the arch.
    const opening = ARCH_OPENING.map((corner) => onPaper([...corner, DEPTH.glass]));
    const storeys = [1, 2, 3].map((index) => HQ.podium.height + HQ.wing.storey * index);
    for (const stroke of volume()) {
      if (stroke.name !== "glass") continue;
      for (const { at: point, way } of along(stroke)) {
        if (Math.abs(way[1]) < 1e-9 && wellInside(opening, point)) for (const y of storeys) expect(Math.abs(point[1] - y)).toBeGreaterThan(0.2);
      }
    }
  });

  it("open the arch on five trays that are inside it, a floor each, the middle one come forward", () => {
    const boxes = trayBoxes();
    expect(boxes).toHaveLength(FLOORS.length);
    expect(boxes.map(({ y1 }) => Number(y1.toFixed(6)))).toEqual([3.7, 6.2, 8.7, 11.2, 13.7]);
    for (const { x0, x1, y0, y1, z0, z1 } of boxes) {
      for (const corner of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) expect(insideOutline(ARCH_OPENING, ...corner), `${corner}`).toBe(true);
      expect(z0).toBeGreaterThan(CUT.wall);
      expect(z1).toBeGreaterThan(z0);
      expect(z1).toBeLessThan(DEPTH.archFront);
    }
    const fronts = boxes.map(({ z1 }) => z1);
    expect(fronts.filter((z) => z === Math.min(...fronts))).toHaveLength(boxes.length - 1);
    expect(fronts[2]).toBe(Math.max(...fronts));
    // They are drawn where the closed drawing has the glass, and nowhere else.
    const mouth = [ARCH_LEFT[1]!, ARCH_LEFT[2]!, ARCH_RIGHT[0]!].map((corner) => onPaper([...corner, DEPTH.archFront]));
    const trays = opened().filter(({ name }) => name === "tray" || name === "tray-out");
    expect(new Set(trays.map(({ name }) => name)).size).toBe(2);
    for (const stroke of trays) for (const { at: point } of along(stroke)) expect(insideOutline(mouth, ...point) || toEdge(mouth, point) < 0.01, `${point}`).toBe(true);
    expect(volume().some(({ name }) => name.startsWith("tray"))).toBe(false);
    expect(opened().some(({ name }) => name === "porch")).toBe(false);
  });
});

/** A canvas that remembers what was drawn on it, for a place with none. */
function paper() {
  const drawn: { readonly colour: unknown; readonly width: number }[] = [];
  const context: Record<string, unknown> = { createLinearGradient: () => ({ addColorStop: () => {} }) };
  for (const quiet of ["fillRect", "beginPath", "moveTo", "lineTo", "closePath", "fill"]) context[quiet] = () => {};
  context.stroke = () => drawn.push({ colour: context.strokeStyle, width: context.lineWidth as number });
  const canvas = { width: 0, height: 0, getContext: () => context };
  vi.stubGlobal("document", { createElement: () => canvas });
  return { drawn, canvas };
}

describe("the notebook on the table", () => {
  afterEach(() => vi.unstubAllGlobals());
  const laid = () => {
    const { drawn, canvas } = paper();
    const book = new OpenBook();
    const meshes: Mesh<BufferGeometry, MeshStandardMaterial>[] = [];
    book.root.updateMatrixWorld(true);
    book.root.traverse((object) => object instanceof Mesh && meshes.push(object));
    return { book, meshes, drawn, canvas };
  };
  const corners = ({ geometry, matrixWorld }: Mesh<BufferGeometry, MeshStandardMaterial>) => {
    const [position, uv] = [geometry.getAttribute("position"), geometry.getAttribute("uv")];
    return Array.from({ length: position.count }, (_, index) => ({ at: new Vector3().fromBufferAttribute(position, index).applyMatrix4(matrixWorld), u: uv.getX(index), v: uv.getY(index) }));
  };

  it("lies on it whole, ribbon and all, as big as the layout says, and costs next to nothing", () => {
    const { book, meshes } = laid();
    const { table, reading } = HQ.reception.decor;
    const top = HQ.podium.height + table.height;
    expect(meshes.length).toBeLessThanOrEqual(3);
    expect(book.triangles).toBeGreaterThan(100);
    expect(book.triangles).toBeLessThan(400);
    const all = meshes.flatMap(corners).map(({ at }) => at);
    for (const { x, y, z } of all) {
      expect(x > table.x0 + 0.05 && x < table.x1 - 0.05 && z > table.z0 + 0.05 && z < table.z1 - 0.05, `${x}, ${z}`).toBe(true);
      expect(y).toBeGreaterThanOrEqual(top - 1e-9);
      expect(y).toBeLessThan(top + 0.05);
    }
    const across = all.map(({ z }) => z);
    expect(Math.max(...across) - Math.min(...across)).toBeCloseTo(reading.book.width, 6);
    expect((Math.max(...across) + Math.min(...across)) / 2).toBeCloseTo(reading.book.z, 6);
    expect(Math.min(...all.map(({ x }) => x))).toBeCloseTo(reading.book.x - reading.book.height / 2, 6);
    book.dispose();
  });

  it("is the right way up for whoever stands beside the table: the façade on their left, the volume on their right", () => {
    const { book, meshes, canvas } = laid();
    const { stand, book: place } = HQ.reception.decor.reading;
    // They look along -x, and so their left is +z.
    expect(stand.x).toBeGreaterThan(place.x);
    // The pages are the head of the picture; the edges of the leaves, the ribbon and the cover have the foot of it.
    const pages = meshes.flatMap(corners).filter(({ v }) => v === 1 || Math.abs(v - (1 - 688 / canvas.height)) < 1e-6);
    const [head, foot] = [pages.filter(({ v }) => v === 1), pages.filter(({ v }) => v < 1)];
    expect(Math.max(...head.map(({ at }) => at.x))).toBeLessThan(Math.min(...foot.map(({ at }) => at.x)));
    for (const { at, u } of pages) if (Math.abs(u - 0.5) > 0.01) expect(Math.sign(at.z - place.z)).toBe(Math.sign(0.5 - u));
    book.dispose();
  });

  it("has every face turned the way it is lit, and the letters in the colour of the house on both pages", () => {
    const { book, meshes, drawn } = laid();
    for (const { geometry } of meshes) {
      const [position, normal] = [geometry.getAttribute("position"), geometry.getAttribute("normal")];
      for (let index = 0; index < position.count; index += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, index + k)) as [Vector3, Vector3, Vector3];
        const face = b.clone().sub(a).cross(c.clone().sub(a));
        expect(face.length()).toBeGreaterThan(1e-9);
        for (let k = 0; k < 3; k += 1) expect(face.clone().normalize().dot(new Vector3().fromBufferAttribute(normal, index + k)), `${index}`).toBeGreaterThan(0.7);
      }
    }
    expect(drawn.filter(({ colour }) => colour === INK.signal)).toHaveLength(2);
    expect(drawn.length).toBeGreaterThan(200);
    book.dispose();
  });

  it("takes the room's light when there is one, and gives back all that it made", () => {
    const { book, meshes } = laid();
    const [mesh] = meshes as [Mesh<BufferGeometry, MeshStandardMaterial>];
    const room = {} as Texture;
    const before = mesh.material.version;
    book.reflect(room);
    expect(mesh.material.envMap).toBe(room);
    expect(mesh.material.version).toBe(before + 1);
    // Told the same again, as it is on every change of the lobby's, it does not ask for its program once more.
    book.reflect(room);
    expect(mesh.material.version).toBe(before + 1);

    const gone: string[] = [];
    mesh.geometry.addEventListener("dispose", () => gone.push("geometry"));
    mesh.material.addEventListener("dispose", () => gone.push("material"));
    mesh.material.map!.addEventListener("dispose", () => gone.push("picture"));
    expect(mesh.material.emissiveMap).toBe(mesh.material.map);
    book.dispose();
    expect(gone.sort()).toEqual(["geometry", "material", "picture"]);
    expect(book.root.children).toHaveLength(0);
  });
});

/** Every text of a language's notebook, by where it is. */
const textsOf = (words: BookWords): Record<string, string> => ({
  title: words.title,
  close: words.close,
  parts: words.parts,
  building: words.building,
  turn: words.turn,
  study: words.study,
  made: words.made,
  question: words.question,
  route: words.route("X"),
  ...Object.fromEntries(words.pages.flatMap((page, index) => [
    [`${index}.title`, page.title],
    [`${index}.name`, page.drawing.name],
    [`${index}.description`, page.drawing.description],
    ...page.lines.map((line, at) => [`${index}.${at}`, line]),
  ])),
});

describe("what the notebook says", () => {
  it("is all there in the three languages, the same things in each", () => {
    const { pt, en } = { pt: DICTIONARIES.pt.book, en: DICTIONARIES.en.book };
    const keys = (value: unknown): unknown => (Array.isArray(value) ? value.map(keys) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, keys(inner)])) : typeof value);
    for (const locale of LOCALES) {
      expect(keys(DICTIONARIES[locale].book), locale).toEqual(keys(pt));
      for (const [where, text] of Object.entries(textsOf(DICTIONARIES[locale].book))) expect(text.trim().length, `${locale} ${where}`).toBeGreaterThan(3);
    }
    // No English left in the other two.
    for (const locale of ["pt", "es"] as const) for (const [where, text] of Object.entries(textsOf(DICTIONARIES[locale].book))) expect(text, `${locale} ${where}`).not.toBe(textsOf(en)[where]);
  });

  it("is short, in whole sentences, three to a page at most, and without a dash", () => {
    for (const locale of LOCALES) {
      const words = DICTIONARIES[locale].book;
      for (const [where, text] of Object.entries(textsOf(words))) {
        expect(text, `${locale} ${where}`).not.toMatch(/[—–]|undefined|\s{2}|\.\.\./);
        expect(text.length, `${locale} ${where}`).toBeLessThanOrEqual(180);
      }
      for (const { lines } of words.pages) {
        expect(lines.length).toBeGreaterThan(1);
        expect(lines.length).toBeLessThanOrEqual(3);
        for (const line of lines) expect(line.match(/[.!?](\s|$)/g), line).toHaveLength(1);
      }
      expect(words.question).toMatch(/\?$/);
      expect(words.route(DICTIONARIES[locale].floors.projects.name)).toContain(DICTIONARIES[locale].floors.projects.name);
    }
    expect(DICTIONARIES.pt.book.question).toBe("Quer ver como uma ideia vira um projeto?");
    expect(DICTIONARIES.pt.book.route(DICTIONARIES.pt.floors.projects.name)).toBe("Traçar caminho para Projetos");
  });

  it("says of the building only what is so: no figure but the miniature's own scale, and Rick spoken of as somebody else", () => {
    const first = { pt: /\b(eu|meu|minha|meus|minhas|nós|nosso|nossa)\b/i, en: /\b(I|my|me|we|our)\b/, es: /\b(yo|mi|mis|nosotros|nuestro|nuestra)\b/i } as const;
    for (const locale of LOCALES) {
      const all = Object.values(textsOf(DICTIONARIES[locale].book)).join(" ");
      expect(all.match(/\d+/g), locale).toEqual(["1", String(HQ.reception.model.scale)]);
      expect(all).not.toMatch(first[locale]);
      expect(all).toContain("Rick");
    }
    // What it tells one to go and look at: three peaks, the slab the tallest, the arch further forward than the other two, and a tray for each floor.
    const peaks = SKYLINE.filter(([, y], index) => index > 0 && y > SKYLINE[index - 1]![1] && y > (SKYLINE[index + 1]?.[1] ?? Infinity));
    expect(peaks).toHaveLength(3);
    expect(Math.max(...peaks.map(([, y]) => y))).toBe(HQ.slab.summitY);
    expect(Math.min(DEPTH.archFront - DEPTH.wingFront, DEPTH.archFront - DEPTH.slabFront)).toBeGreaterThan(0);
    expect(arch.apexX).toBeLessThan(HQ.slab.summitX);
    expect(trayBoxes()).toHaveLength(5);
  });
});

describe("the notebook, read", () => {
  /** A text as it is in a page: with its quotes and its ampersands written as a page writes them. */
  const written = (text: string) => renderToStaticMarkup(createElement("i", null, text)).slice(3, -4);
  const count = (html: string, id: string) => html.split(`data-testid="${id}"`).length - 1;
  const inLocale = (locale: (typeof LOCALES)[number], element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement(LocaleProvider, { locale } as Parameters<typeof LocaleProvider>[0], element));
  const leafOf = (locale: (typeof LOCALES)[number], leaf: Leaf) => inLocale(locale, createElement(BookLeaf, { leaf, onTrace: () => {} }));

  it("opens on its first page, with the way out and both of its parts at hand and no button that cannot be reached", () => {
    for (const locale of LOCALES) {
      const { book, lobby } = DICTIONARIES[locale];
      const html = inLocale(locale, createElement(StudioBookPanel));
      for (const id of ["book-panel", "book-close", "book-building", "book-reflections", "book-previous", "book-next", "book-page"]) expect(count(html, id), `${locale} ${id}`).toBe(1);
      expect(html).toContain('data-page="1"');
      for (const text of [book.close, book.building, lobby.reflections.title, lobby.reflections.previous, lobby.reflections.next]) expect(html, `${locale} ${text}`).toContain(written(text));
      expect(html).not.toMatch(/<button[^>]*\sdisabled/);
    }
  });

  it("has a study on each of its three pages, named, described and said to be one; and the way to the projects on the last alone", () => {
    for (const locale of LOCALES) {
      const { book, floors, lobby } = DICTIONARIES[locale];
      const frames = new Set<string>();
      for (const leaf of LEAVES) {
        if (leaf === "reflections") continue;
        const html = leafOf(locale, leaf);
        const { title, lines, drawing } = book.pages[leaf - 1]!;
        expect(html).toContain(`data-page="${leaf}"`);
        for (const text of [book.title, title, ...lines, book.made]) expect(html, `${locale} ${leaf}`).toContain(written(text));
        expect(html).toContain(`${book.study} ${lobby.reflections.position(leaf, 3)}`);
        const [, frame, labelled, described] = /<svg viewBox="([^"]+)"[^>]*role="img"[^>]*aria-labelledby="([^"]+)"[^>]*aria-describedby="([^"]+)"/.exec(html)!;
        frames.add(frame!);
        expect(html).toContain(`<title id="${labelled}">${written(drawing.name)}</title>`);
        expect(html).toContain(`<desc id="${described}">${written(drawing.description)}</desc>`);
        expect(html).toContain('data-part="monogram"');
        expect(html.includes('data-part="tray-out"')).toBe(leaf === 3);
        // The first is the one that is drawn as one line, as the loading drew it.
        expect(html.includes('pathLength="1"')).toBe(leaf === 1);
        // A few paths for it, and not one for each line.
        expect(html.split("<path").length - 1).toBeLessThan(30);
        expect(html).not.toContain("NaN");
        expect(count(html, "book-route")).toBe(leaf === 3 ? 1 : 0);
        expect(html.includes(written(book.question))).toBe(leaf === 3);
        if (leaf === 3) expect(html).toContain(written(book.route(floors.projects.name)));
      }
      // The same frame for the three: turning the page does not move the building.
      expect(frames.size).toBe(1);
    }
  });

  it("keeps the lobby's four sentences, as the lobby has them: who, where, when, what it is and what was actually said", () => {
    for (const locale of LOCALES) {
      const { lobby, memorial, sentences } = DICTIONARIES[locale];
      const html = leafOf(locale, "reflections");
      expect(html).toContain('data-page="reflections"');
      expect(html).toContain(written(lobby.reflections.title));
      expect(REFLECTIONS).toHaveLength(4);
      for (const id of REFLECTIONS) {
        const words = id === "jobs" ? memorial : sentences[id];
        const article = html.slice(html.indexOf(`data-sentence="${id}"`)).split("</article>")[0]!;
        for (const text of [words.quote, words.author, words.source, words.note]) expect(article, `${locale} ${id}`).toContain(written(text));
        expect(words.source, `${locale} ${id}`).toMatch(/\b(19|20)\d\d\b/);
        // Under the note, which says that it is there; and read out in its own language.
        if (words.original) expect(article.indexOf(`lang="en">“${written(words.original)}`)).toBeGreaterThan(article.indexOf(written(words.note)));
        else expect(article).not.toContain('lang="en"');
      }
    }
  });
});
