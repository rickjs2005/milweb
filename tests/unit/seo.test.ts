import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { homeMetadata, SHARE_IMAGE } from "@/components/experience/HomePage";
import { SiteIndex } from "@/components/experience/SiteIndex";
import { knownTechnologies, ORG_ID, PERSON_ID, structuredData, workAddress } from "@/components/experience/structuredData";
import { CLIPS, OFFICE, worksOf } from "@/data/portfolio";
import { LOUNGE_ANSWERS, LOUNGE_QUESTIONS } from "@/data/lounge";
import { SITE } from "@/data/site";
import { SOCIAL } from "@/data/social";
import { DICTIONARIES } from "@/i18n";
import { HTML_LANG, LOCALES, PREFIX } from "@/i18n/config";
import { llmsText } from "@/lib/llms";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";

type Node = Record<string, unknown> & { "@type": string };
const graphOf = (locale: (typeof LOCALES)[number]) => (JSON.parse(structuredData(locale)) as { "@graph": Node[] })["@graph"];
const nodeOf = (graph: Node[], type: string) => graph.find((node) => node["@type"] === type);

describe("what the page says about itself", () => {
  it("names itself and the person behind it, its own address and the other two languages, in each language", () => {
    for (const locale of LOCALES) {
      const metadata = homeMetadata(locale);
      const words = DICTIONARIES[locale].meta;
      expect(metadata.title).toEqual({ absolute: words.title });
      // Whoever searches for Rick finds his name in the result's title.
      expect(words.title).toContain(SITE.person);
      expect(metadata.description).toBe(words.description);
      // A result cuts a description longer than this in the middle of a word.
      expect(words.description.length, locale).toBeLessThanOrEqual(160);
      expect(words.title.length, locale).toBeLessThanOrEqual(60);
      expect(metadata.alternates?.canonical).toBe(PREFIX[locale] || "/");
      const languages = metadata.alternates?.languages as Record<string, string>;
      for (const other of LOCALES) expect(languages[HTML_LANG[other]]).toBe(PREFIX[other] || "/");
      expect(languages["x-default"]).toBe("/");
      expect(metadata.robots).toMatchObject({ index: true, follow: true });
      expect(metadata.openGraph).toMatchObject({ title: words.title, description: words.description });
    }
  });

  it("offers a share image, a sitemap and absolute addresses only once the site has an address", () => {
    // In the tests, as on a machine where nothing is configured, there is no address.
    expect(SITE.url).toBeNull();
    for (const locale of LOCALES) {
      const metadata = homeMetadata(locale);
      expect((metadata.openGraph as { images?: unknown }).images).toBeUndefined();
      expect((metadata.openGraph as { url?: unknown }).url).toBeUndefined();
      expect(metadata.twitter).toMatchObject({ card: "summary" });
    }
    expect(sitemap()).toEqual([]);
    expect(robots()).toEqual({ rules: [{ userAgent: "*", allow: "/" }] });
    // The picture itself is the size a share card asks for.
    expect(SHARE_IMAGE).toEqual({ url: "/og.jpg", width: 1200, height: 630 });
  });
});

describe("the page as data (schema.org)", () => {
  it("is one studio and one person: the studio under the light site's own identifier, Rick under his name and profiles", () => {
    for (const locale of LOCALES) {
      const json = structuredData(locale);
      expect(json).not.toContain("<");
      const graph = graphOf(locale);
      const studio = nodeOf(graph, "ProfessionalService")!;
      // The light site: `${SITE_URL}/#milweb` (milweb/src/lib/inline-scripts.ts).
      expect(ORG_ID).toBe("https://milweb.com.br/#milweb");
      expect(studio).toMatchObject({ "@id": ORG_ID, name: "MilWeb", url: SITE.classicUrl, founder: { "@id": PERSON_ID } });
      if (SOCIAL.instagram) expect(studio.sameAs).toEqual([SOCIAL.instagram]);

      const person = nodeOf(graph, "Person")!;
      expect(person).toMatchObject({
        "@id": PERSON_ID,
        name: SITE.person,
        // How the light site spells him in its own data.
        alternateName: "Rick Januario",
        jobTitle: OFFICE.role[locale],
        email: `mailto:${OFFICE.email}`,
        worksFor: { "@id": ORG_ID },
      });
      expect(person.sameAs).toEqual([OFFICE.github, OFFICE.linkedin, SOCIAL.youtube].filter(Boolean));
      // Nothing the site does not have or say: no street address, no rating, no price, no review.
      for (const key of ["address", "aggregateRating", "review", "offers", "url"]) expect(person[key], key).toBeUndefined();
      expect(json).not.toMatch(/aggregateRating|"review"|"offers"|"price"/);
      // Without an address of its own the site is not described as a WebSite, and the page has no URL.
      expect(nodeOf(graph, "WebSite")).toBeUndefined();
      expect(nodeOf(graph, "WebPage")!.url).toBeUndefined();
    }
  });

  it("knows about the technologies most of his projects are built with", () => {
    const known = knownTechnologies();
    expect(known.length).toBeGreaterThan(2);
    for (const name of known) {
      expect(name, name).not.toMatch(/\s+v?\d+$/);
      const uses = worksOf("projects").filter((work) => work.stack.some((item) => item === name || item.startsWith(`${name} `)));
      expect(uses.length, name).toBeGreaterThanOrEqual(5);
    }
  });

  it("lists the projects floor's pieces, each where it is seen", () => {
    for (const locale of LOCALES) {
      const page = nodeOf(graphOf(locale), "WebPage")!;
      expect(page).toMatchObject({ name: DICTIONARIES[locale].meta.title, inLanguage: HTML_LANG[locale], about: { "@id": PERSON_ID } });
      const list = page.mainEntity as { numberOfItems: number; itemListElement: { position: number; item: Record<string, unknown> }[] };
      const works = worksOf("projects");
      expect(list.numberOfItems).toBe(works.length);
      list.itemListElement.forEach((entry, at) => {
        const work = works[at]!;
        expect(entry.position).toBe(at + 1);
        expect(entry.item).toMatchObject({
          "@type": "CreativeWork",
          name: work.title,
          description: work.tagline[locale],
          creator: { "@id": PERSON_ID },
        });
        expect(entry.item.url ?? null).toBe(workAddress(work, locale));
      });
    }
  });
});

describe("the building as a page of text", () => {
  it("says everything the walls show, in each language, with one heading over it all", () => {
    for (const locale of LOCALES) {
      // As a reader gets it: the markup's own escapes turned back into the characters they stand for.
      const html = renderToStaticMarkup(createElement(SiteIndex, { locale }))
        .replaceAll("&#x27;", "'")
        .replaceAll("&quot;", '"')
        .replaceAll("&amp;", "&");
      const words = DICTIONARIES[locale];
      expect(html.match(/<h1/g)).toHaveLength(1);
      expect(html).toContain(`>${words.index.name}</h1>`);
      // Who, what and where, first.
      expect(html).toContain(OFFICE.role[locale]);
      expect(html).toContain(words.index.founder);
      expect(html).toContain(words.index.light);
      expect(html).toContain(`href="${SITE.classicUrl}${PREFIX[locale]}"`);
      for (const floor of ["projects", "sketches", "lab"] as const) {
        for (const work of worksOf(floor)) {
          // Its case on the light site, where the light site has one.
          if (work.page) expect(html, `${locale} ${work.slug}`).toContain(`/work/${work.slug}"`);
          else expect(html, `${locale} ${work.slug}`).not.toContain(`/work/${work.slug}"`);
          // What the light site wrote of it, or — for a piece it has no page for — what its repository says.
          for (const said of [work.problem, work.result, work.summary])
            if (said) expect(html, `${locale} ${work.slug}`).toContain(said[locale]);
          expect(html, `${locale} ${work.slug}`).toContain(work.tagline[locale]);
          if (work.live) expect(html).toContain(`href="${work.live}"`);
        }
      }
      for (const clip of CLIPS) if (clip.video) expect(html).toContain(`href="${clip.video}"`);
      // The sketch room's pieces are studies, and the page says so as the wall does.
      expect(html).toContain(words.exhibit.concept);
      // How to reach Rick, as the office gives it.
      expect(html).toContain(`mailto:${OFFICE.email}`);
      expect(html).toContain(`https://wa.me/${OFFICE.whatsapp}?text=`);
      expect(html).toContain(OFFICE.github);
      expect(html).toContain(OFFICE.linkedin);
      // What the lounge answers, and only what it answers.
      for (const question of LOUNGE_QUESTIONS) {
        const { text, steps } = LOUNGE_ANSWERS[question];
        const answered = text !== null || steps.length > 0;
        expect(html.includes(`data-question="${question}"`), `${locale} ${question}`).toBe(answered);
        if (text) expect(html).toContain(text[locale]);
        for (const step of steps) expect(html).toContain(step.title[locale]);
      }
      // Five floors, each under its own name.
      expect(html.match(/data-floor="/g)).toHaveLength(5);
    }
  });
});

describe("/llms.txt", () => {
  const text = llmsText();

  it("follows the proposal's shape: a title, a summary, then sections of links", () => {
    const lines = text.split("\n");
    expect(lines[0]).toBe(`# ${DICTIONARIES.pt.index.name} (${SITE.name})`);
    expect(lines[2]).toBe(`> ${DICTIONARIES.pt.meta.description}`);
    expect(text.match(/^# /gm)).toHaveLength(1);
    expect(text).toContain("\n## Optional\n");
    expect(text.endsWith("\n")).toBe(true);
  });

  it("says who he is, how to reach him, what he answers and every piece, with where it is seen", () => {
    expect(text).toContain(`${SITE.person} · ${OFFICE.role.pt}`);
    expect(text).toContain(`https://wa.me/${OFFICE.whatsapp}`);
    expect(text).toContain(`mailto:${OFFICE.email}`);
    expect(text).toContain(OFFICE.linkedin);
    expect(text).toContain(OFFICE.github);
    for (const question of LOUNGE_QUESTIONS) {
      const { text: answer, steps } = LOUNGE_ANSWERS[question];
      expect(text.includes(DICTIONARIES.pt.lounge.questions[question]), question).toBe(answer !== null || steps.length > 0);
    }
    for (const floor of ["projects", "lab", "sketches"] as const) {
      for (const work of worksOf(floor)) {
        expect(text, work.slug).toContain(work.title.replace(/([[\]])/g, "\\$1"));
        const address = workAddress(work, "pt");
        if (address) expect(text, work.slug).toContain(`](${address})`);
      }
    }
    for (const clip of CLIPS) expect(text, clip.slug).toContain(clip.title.pt.replace(/([[\]])/g, "\\$1"));
    // A study of somebody else's brand says it is one.
    for (const work of worksOf("sketches").filter((piece) => piece.unofficial)) {
      const entry = text.split("\n").find((line) => line.includes(work.title.replace(/([[\]])/g, "\\$1")))!;
      expect(entry, work.slug).toContain(DICTIONARIES.pt.walls.concept);
    }
  });

  it("never names what the building must not", () => {
    expect(text).not.toMatch(/KPM/i);
  });
});
