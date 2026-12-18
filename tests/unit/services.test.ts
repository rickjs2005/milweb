import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ORG_ID, structuredData } from "@/components/experience/structuredData";
import { LightPage } from "@/components/light/LightPage";
import { ServicePage, serviceMetadata } from "@/components/light/ServicePage";
import { LOUNGE_ANSWERS, LOUNGE_QUESTIONS } from "@/data/lounge";
import { SERVICES, servicePath } from "@/data/services";
import { SOCIAL } from "@/data/social";
import { DICTIONARIES } from "@/i18n";
import { HTML_LANG, LOCALES, type Locale } from "@/i18n/config";
import { llmsText } from "@/lib/llms";

const ROOT = path.resolve(__dirname, "../..");
const FOLDER: Record<Locale, string> = { pt: "src/app/(pt)", en: "src/app/(en)/en", es: "src/app/(es)/es" };

type Node = Record<string, unknown> & { "@type": string };
/** The JSON-LD graph a rendered page carries. */
const graphOf = (html: string): Node[] => {
  const block = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html);
  expect(block, "a JSON-LD block").not.toBeNull();
  return (JSON.parse(block![1]!) as { "@graph": Node[] })["@graph"];
};
const nodeOf = (graph: Node[], type: string) => graph.find((node) => node["@type"] === type);
/** What the page shows as text, the way a reader gets it (entities undone, comments gone). */
const visible = (html: string) =>
  html
    .replace(/<!-- -->/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");

describe("the service pages", () => {
  it("are the light site's five, each complete in the three languages", () => {
    expect(SERVICES.map((service) => service.slug)).toEqual(["criacao-de-sites", "catalogo-whatsapp", "landing-pages", "loja-virtual", "sistemas-sob-medida"]);
    for (const service of SERVICES) {
      for (const locale of LOCALES) {
        for (const field of ["label", "metaTitle", "metaDescription", "eyebrow", "title", "titleHighlight", "sub", "ctaWhats"] as const) {
          expect(service[field][locale].trim(), `${service.slug} ${field} ${locale}`).not.toBe("");
        }
        expect(service.metaDescription[locale].length, `${service.slug} ${locale}`).toBeLessThanOrEqual(165);
      }
      expect(service.benefits.length).toBeGreaterThan(2);
      expect(service.steps.length).toBeGreaterThan(2);
      expect(service.faq.length).toBeGreaterThan(1);
    }
  });

  it("each has its page at the address the earlier site gave it, in each language", () => {
    for (const service of SERVICES) {
      for (const locale of LOCALES) {
        const file = path.join(ROOT, FOLDER[locale], service.path[locale], "page.tsx");
        expect(existsSync(file), file).toBe(true);
        const source = readFileSync(file, "utf8");
        expect(source).toContain(`serviceMetadata("${service.slug}", "${locale}")`);
        expect(source).toContain(`<ServicePage slug="${service.slug}" locale="${locale}" />`);
      }
    }
  });

  it("show the service: one heading with its whole headline, what comes with it, how it goes, its questions", () => {
    for (const service of SERVICES) {
      for (const locale of LOCALES) {
        const html = visible(renderToStaticMarkup(createElement(ServicePage, { slug: service.slug, locale })));
        expect(html.match(/<h1\b/g)).toHaveLength(1);
        expect(html).toContain(service.title[locale]);
        expect(html).toContain(service.titleHighlight[locale]);
        for (const benefit of service.benefits) expect(html).toContain(benefit.title[locale]);
        for (const step of service.steps) expect(html).toContain(step.title[locale]);
        for (const pair of service.faq) {
          expect(html).toContain(pair.q[locale]);
          expect(html).toContain(pair.a[locale]);
        }
        // WhatsApp opens with the service's own message.
        if (SOCIAL.whatsapp) expect(html).toContain(`${SOCIAL.whatsapp}?text=${encodeURIComponent(service.ctaWhats[locale])}`);
        // The other four are a link away, and so are the other languages of this one.
        for (const other of SERVICES) if (other !== service) expect(html).toContain(`href="${servicePath(other, locale)}"`);
        for (const code of LOCALES) expect(html).toContain(`href="${servicePath(service, code)}"`);
        expect(html).not.toMatch(/<canvas|<video|<iframe/);
      }
    }
  });

  it("say as data what they show: the service under the studio, its questions word for word, the way back", () => {
    for (const service of SERVICES) {
      for (const locale of LOCALES) {
        const graph = graphOf(renderToStaticMarkup(createElement(ServicePage, { slug: service.slug, locale })));
        const node = nodeOf(graph, "Service")!;
        expect(node).toMatchObject({ name: service.label[locale], description: service.metaDescription[locale], provider: { "@id": ORG_ID } });
        expect(String(node.url)).toMatch(new RegExp(`${servicePath(service, locale)}$`));
        const faq = nodeOf(graph, "FAQPage")! as unknown as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
        expect(faq.mainEntity.map((question) => question.name)).toEqual(service.faq.map((pair) => pair.q[locale]));
        expect(faq.mainEntity.map((question) => question.acceptedAnswer.text)).toEqual(service.faq.map((pair) => pair.a[locale]));
        const trail = nodeOf(graph, "BreadcrumbList")! as unknown as { itemListElement: { position: number; name: string }[] };
        expect(trail.itemListElement.map((item) => item.name)).toEqual(["MilWeb", service.label[locale]]);
        expect(nodeOf(graph, "ProfessionalService")?.["@id"]).toBe(ORG_ID);
      }
    }
  });

  it("name their own address and their other two languages for search engines", () => {
    for (const service of SERVICES) {
      for (const locale of LOCALES) {
        const metadata = serviceMetadata(service.slug, locale);
        expect(metadata.title).toEqual({ absolute: `${service.metaTitle[locale]} | MilWeb` });
        expect(metadata.description).toBe(service.metaDescription[locale]);
        expect(metadata.alternates?.canonical).toBe(servicePath(service, locale));
        expect(metadata.alternates?.languages).toEqual({
          ...Object.fromEntries(LOCALES.map((code) => [HTML_LANG[code], servicePath(service, code)])),
          "x-default": servicePath(service, "pt"),
        });
      }
    }
  });
});

describe("the studio as data", () => {
  it("is described, reachable, and lists every service at its address, on the building's pages too", () => {
    for (const locale of LOCALES) {
      const graph = (JSON.parse(structuredData(locale)) as { "@graph": Node[] })["@graph"];
      const studio = nodeOf(graph, "ProfessionalService")! as Node & { hasOfferCatalog: { itemListElement: { itemOffered: { name: string; url: string } }[] } };
      expect(studio.description).toBeTruthy();
      expect(studio).toMatchObject({ address: { addressCountry: "BR" }, knowsLanguage: LOCALES.map((code) => HTML_LANG[code]) });
      expect(studio.contactPoint).toMatchObject({ "@type": "ContactPoint", contactType: "sales" });
      const offered = studio.hasOfferCatalog.itemListElement.map((offer) => offer.itemOffered);
      expect(offered.map((item) => item.name)).toEqual(SERVICES.map((service) => service.label[locale]));
      for (const [at, item] of offered.entries()) expect(item.url.endsWith(servicePath(SERVICES[at]!, locale))).toBe(true);
      // Nothing that is not shown: no price, no rating, no street address.
      const text = structuredData(locale);
      expect(text).not.toMatch(/"price"|aggregateRating|"review"|streetAddress/);
    }
  });

  it("on the Light page: the work shown, and the questions and answers word for word", () => {
    for (const locale of LOCALES) {
      const html = renderToStaticMarkup(createElement(LightPage, { locale }));
      const graph = graphOf(html);
      const page = nodeOf(graph, "WebPage")! as Node & { mainEntity: { itemListElement: unknown[] } };
      expect(page.mainEntity.itemListElement.length).toBe((html.match(/data-work="/g) ?? []).length);
      const faq = nodeOf(graph, "FAQPage")! as unknown as { mainEntity: { name: string }[] };
      const asked = LOUNGE_QUESTIONS.filter((question) => LOUNGE_ANSWERS[question].text || LOUNGE_ANSWERS[question].steps.length > 0);
      expect(faq.mainEntity.map((question) => question.name)).toEqual(asked.map((question) => DICTIONARIES[locale].lounge.questions[question]));
      for (const question of faq.mainEntity) expect(visible(html)).toContain(question.name);
    }
  });
});

describe("/llms.txt", () => {
  it("starts with the services, each with its page, before anything else", () => {
    const text = llmsText();
    const words = DICTIONARIES.pt;
    const services = text.indexOf(`## ${words.light.sections.services}\n`);
    expect(services).toBeGreaterThan(0);
    expect(services).toBeLessThan(text.indexOf(`## ${words.floors.office.name}\n`));
    for (const service of SERVICES) {
      const escaped = servicePath(service, "pt").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      expect(text).toMatch(new RegExp(`\\]\\((?:https?://[^)]*)?${escaped}\\): `));
    }
  });
});
