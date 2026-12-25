import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CLIENT_FILMS, CLIENT_WORK, FEATURED_WORK, LightPage, lightMetadata, lightViewport } from "@/components/light/LightPage";
import { OFFICE, worksOf } from "@/data/portfolio";
import { SERVICES, servicePath } from "@/data/services";
import { DICTIONARIES } from "@/i18n";
import { HTML_LANG, LOCALES } from "@/i18n/config";
import {
  cameBack,
  EXPERIENCE_KEY,
  IMMERSIVE_PATH,
  LIGHT_PATH,
  LIGHT_SECTIONS,
  rememberedExperience,
  rememberExperience,
} from "@/lib/experience-mode";
import nextConfig from "../../next.config";

const render = (locale: (typeof LOCALES)[number]) => renderToStaticMarkup(createElement(LightPage, { locale }));
const ROOT = path.resolve(__dirname, "../..");

/**
 * Every module a file pulls in at run time, followed through the project's own files: `import
 * type` is left out, as the compiler leaves it out. What leaves the project is returned by name.
 */
function importsOf(entry: string): { files: Set<string>; packages: Set<string> } {
  const files = new Set<string>();
  const packages = new Set<string>();
  const resolve = (from: string, spec: string): string | null => {
    const base = spec.startsWith("@/") ? path.join(ROOT, "src", spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : null;
    if (!base) return null;
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
      if (existsSync(candidate) && !candidate.endsWith(path.sep) && /\.(tsx?|json)$/.test(candidate)) return candidate;
    }
    return null;
  };
  const walk = (file: string) => {
    if (files.has(file)) return;
    files.add(file);
    if (file.endsWith(".json")) return;
    const source = readFileSync(file, "utf8");
    const pattern = /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/g;
    for (const match of source.matchAll(pattern)) {
      const spec = match[1]!;
      const next = resolve(file, spec);
      if (next) walk(next);
      else if (!spec.startsWith(".") && !spec.startsWith("@/")) packages.add(spec);
    }
  };
  walk(path.join(ROOT, entry));
  return { files, packages };
}

describe("the Light version", () => {
  it("is one page per language: one heading over six parts, each one the menu leads to", () => {
    for (const locale of LOCALES) {
      const html = render(locale);
      const { anchors } = DICTIONARIES[locale].light;
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(new Set(Object.values(anchors)).size).toBe(LIGHT_SECTIONS.length);
      for (const section of LIGHT_SECTIONS) {
        expect(html).toContain(`id="${anchors[section]}"`);
        expect(html).toContain(`href="#${anchors[section]}"`);
      }
      // The first link skips the menu.
      expect(html.indexOf('href="#conteudo"')).toBeLessThan(html.indexOf("<nav"));
      expect(html).toContain('id="conteudo"');
    }
  });

  it("shows the building's featured project, then the work made for clients and nothing else, and reaches Rick the same ways", () => {
    expect(CLIENT_WORK.length).toBeGreaterThan(3);
    // Work with a client is always there; a study of the sketch room or the Lab never is.
    for (const work of worksOf("projects")) if (work.client) expect(CLIENT_WORK).toContain(work);
    for (const locale of LOCALES) {
      const html = render(locale);
      for (const work of CLIENT_WORK) expect(html).toContain(`data-work="${work.slug}"`);
      for (const floor of ["sketches", "lab"] as const) {
        for (const work of worksOf(floor)) expect(html).not.toContain(`data-work="${work.slug}"`);
      }
      // The building's featured project is the page's spotlight, once.
      expect(FEATURED_WORK).not.toBeNull();
      expect(html.match(new RegExp(`data-work="${FEATURED_WORK!.slug}"`, "g"))).toHaveLength(1);
      const others = worksOf("projects").filter((work) => !CLIENT_WORK.includes(work) && work !== FEATURED_WORK);
      for (const work of others) expect(html).not.toContain(`data-work="${work.slug}"`);
      // The films are the ones those projects name, and only those.
      expect(CLIENT_FILMS.length).toBeGreaterThan(0);
      for (const clip of CLIENT_FILMS) expect(html).toContain(`data-clip="${clip.slug}"`);
      expect(html.match(/data-clip="/g)).toHaveLength(CLIENT_FILMS.length);
      expect(html).toContain(`mailto:${OFFICE.email}`);
      expect(html).toContain(`https://wa.me/${OFFICE.whatsapp}?text=`);
      expect(html).toContain(`href="${OFFICE.github}"`);
      expect(html).toContain(`href="${OFFICE.linkedin}"`);
    }
  });

  it("draws nothing and plays nothing: the opening's pictures come first, the rest as they come into view", () => {
    for (const locale of LOCALES) {
      const html = render(locale);
      // The attribute, not the word: a project's own text speaks of autoplay.
      expect(html).not.toMatch(/<canvas|<video|<iframe|<[^>]*\sautoplay[\s=>]/);
      const pictures = html.match(/<img\b[^>]*>/g) ?? [];
      expect(pictures.length).toBeGreaterThan(CLIENT_WORK.length * 2);
      for (const picture of pictures) {
        expect(picture).toMatch(/alt="[^"]+"/);
        // Its size is reserved: given outright, or by the frame it fills.
        expect(picture).toMatch(/width="\d+"|data-nimg="fill"/);
      }
      const eager = pictures.filter((picture) => !/loading="lazy"/.test(picture));
      // The computer and the phone of the opening, and nothing else, load at once.
      expect(eager).toHaveLength(2);
    }
  });

  it("leads back to the building and to its own other languages, and to nothing that redirects", () => {
    for (const locale of LOCALES) {
      const html = render(locale);
      expect(html).toContain(`href="${IMMERSIVE_PATH[locale]}"`);
      for (const other of LOCALES) expect(html).toContain(`href="${LIGHT_PATH[other]}" hrefLang="${HTML_LANG[other]}"`);
    }
  });

  it("imports nothing 3D, not even through what it uses", () => {
    for (const entry of ["src/components/light/LightPage.tsx", "src/components/light/ServicePage.tsx"]) {
      const { files, packages } = importsOf(entry);
      const heavy = [...packages].filter((name) => /^(three|@react-three\/|gsap|@gsap\/|@dimforge\/|zustand)/.test(name));
      expect(heavy).toEqual([]);
      const game = [...files].filter((file) => file.includes(`${path.sep}game${path.sep}`) || file.includes(`${path.sep}store${path.sep}`));
      expect(game).toEqual([]);
    }
  });

  it("is paper, not night, down to the browser's own colours", () => {
    expect(lightViewport).toMatchObject({ colorScheme: "light", themeColor: "#f6f3ee" });
  });

  it("names its own address and its other two languages for search engines", () => {
    for (const locale of LOCALES) {
      const metadata = lightMetadata(locale);
      const words = DICTIONARIES[locale].light.meta;
      expect(metadata.title).toEqual({ absolute: words.title });
      expect(metadata.description).toBe(words.description);
      expect(words.description.length).toBeLessThanOrEqual(160);
      expect(metadata.alternates?.canonical).toBe(LIGHT_PATH[locale]);
      expect(metadata.alternates?.languages).toEqual({
        "pt-BR": LIGHT_PATH.pt,
        en: LIGHT_PATH.en,
        es: LIGHT_PATH.es,
        "x-default": LIGHT_PATH.pt,
      });
    }
  });
});

describe("the choice between the two experiences", () => {
  afterEach(() => vi.unstubAllGlobals());

  const storage = () => {
    const values = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => void values.set(key, value),
      },
    });
    return values;
  };

  it("is remembered only once the visitor makes it, and the last one made is what counts", () => {
    const values = storage();
    expect(rememberedExperience()).toBeNull();
    rememberExperience("light");
    expect(values.get(EXPERIENCE_KEY)).toBe("light");
    expect(rememberedExperience()).toBe("light");
    // The Light version's way back says so before it leaves: the home then stays the building.
    rememberExperience("immersive");
    expect(rememberedExperience()).toBe("immersive");
  });

  it("gives way to the browser's own Back, which is a choice too", () => {
    const arrives = (type: string | null) =>
      vi.stubGlobal("performance", {
        getEntriesByType: () => {
          if (type === null) throw new Error("not here");
          return type ? [{ type }] : [];
        },
      });
    for (const [type, back] of [["back_forward", true], ["navigate", false], ["reload", false], ["", false], [null, false]] as const) {
      arrives(type);
      expect(cameBack(), String(type)).toBe(back);
    }
  });

  it("is forgotten, not obeyed, when it is anything else, and holds for the visit where storage is refused", () => {
    const values = storage();
    values.set(EXPERIENCE_KEY, "flat");
    expect(rememberedExperience()).toBeNull();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("denied");
        },
        setItem: () => {
          throw new Error("denied");
        },
      },
    });
    expect(() => rememberExperience("light")).not.toThrow();
    expect(rememberedExperience()).toBeNull();
  });
});

describe("the earlier site's redirects", () => {
  it("still send its old pages home, but leave the Light version and the service pages where they are", async () => {
    // The matcher Next itself reads a redirect's source with (it ships without types).
    const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as {
      pathToRegexp: (source: string) => RegExp;
    };
    // Requests on the site's own address: the rules for its other names (by host) don't apply.
    const rules = ((await nextConfig.redirects?.()) ?? []).filter((candidate) => !candidate.has);
    const destination = (url: string) => rules.find((rule) => pathToRegexp(rule.source).test(url))?.destination ?? null;
    for (const locale of LOCALES) expect(destination(LIGHT_PATH[locale])).toBeNull();
    // The earlier site's index of services leads to the Light version's, in its language.
    expect(destination("/en/services")).toBe("/en/light");
    expect(destination("/servicos")).toBe("/light");
    expect(destination("/es/servicios")).toBe("/es/light");
    // Its service pages are back at their own addresses, in every language.
    for (const service of SERVICES) for (const locale of LOCALES) expect(destination(servicePath(service, locale))).toBeNull();
    expect(destination("/en/about")).toBe("/en");
    expect(destination("/es/contact/form")).toBe("/es");
    expect(destination("/en/lightning")).toBe("/en");
    expect(destination("/en/light/more")).toBe("/en");
    expect(destination("/diagnostico")).toBe("/");
  });

  it("send the site's other names (www, Vercel's own) to its one address, before anything else, keeping the path", async () => {
    const rules = (await nextConfig.redirects?.()) ?? [];
    const byHost = rules.filter((rule) => rule.has?.some((condition) => condition.type === "host"));
    expect(byHost.map((rule) => rule.has?.[0]?.value).sort()).toEqual(["milweb.vercel.app", "www.milweb.com.br"]);
    for (const rule of byHost) {
      expect(rule.source).toBe("/:path*");
      expect(rule.destination).toBe("https://milweb.com.br/:path*");
      expect(rule.permanent).toBe(true);
    }
    // They come first, so an old address on another name goes to the site's own name, then where it leads there.
    expect(rules.slice(0, byHost.length)).toEqual(byHost);
    // The site's own address is never one of them: no rule can loop.
    expect(byHost.some((rule) => rule.has?.some((condition) => condition.value === "milweb.com.br"))).toBe(false);
  });

  it("send the pages search engines still list to the nearest part of the Light version, in their language", async () => {
    const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as {
      pathToRegexp: (source: string) => RegExp;
    };
    // Requests on the site's own address: the rules for its other names (by host) don't apply.
    const rules = ((await nextConfig.redirects?.()) ?? []).filter((candidate) => !candidate.has);
    const rule = (url: string) => rules.find((candidate) => pathToRegexp(candidate.source).test(url));
    const to = (locale: (typeof LOCALES)[number], section: (typeof LIGHT_SECTIONS)[number]) =>
      `${LIGHT_PATH[locale]}#${DICTIONARIES[locale].light.anchors[section]}`;
    const moved = [
      ["/estudio", to("pt", "about")],
      ["/perfil", to("pt", "about")],
      ["/studio", to("pt", "about")],
      ["/contato", to("pt", "contact")],
      ["/contact", to("pt", "contact")],
      ["/projetos", to("pt", "work")],
      ["/services", LIGHT_PATH.pt],
      ["/cv/rick-januario-senior-software-engineer-en.pdf", to("en", "about")],
      ["/en/studio", to("en", "about")],
      ["/en/contact", to("en", "contact")],
      ["/en/work", to("en", "work")],
      ["/es/estudio", to("es", "about")],
      ["/es/contacto", to("es", "contact")],
      ["/es/proyectos", to("es", "work")],
    ] as const;
    for (const [from, destination] of moved) {
      expect(rule(from)?.destination, from).toBe(destination);
      expect(rule(from)?.permanent, from).toBe(true);
    }
    // A project's own page waits for its own page back at the same address: a temporary redirect.
    for (const [from, destination] of [
      ["/projetos/kavita-drones", to("pt", "work")],
      ["/work/terral", to("pt", "work")],
      ["/en/work/terral", to("en", "work")],
      ["/es/proyectos/terral", to("es", "work")],
    ] as const) {
      expect(rule(from)?.destination, from).toBe(destination);
      expect(rule(from)?.permanent, from).toBe(false);
    }
  });
});
