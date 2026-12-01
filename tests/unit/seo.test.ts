import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { homeMetadata, SHARE_IMAGE } from "@/components/experience/HomePage";
import { personJsonLd, SiteIndex } from "@/components/experience/SiteIndex";
import { CLIPS, OFFICE, worksOf } from "@/data/portfolio";
import { SITE } from "@/data/site";
import { DICTIONARIES } from "@/i18n";
import { HTML_LANG, LOCALES, PREFIX } from "@/i18n/config";

describe("what the page says about itself", () => {
  it("names itself, its own address and the other two languages, in each language", () => {
    for (const locale of LOCALES) {
      const metadata = homeMetadata(locale);
      const words = DICTIONARIES[locale].meta;
      expect(metadata.title).toEqual({ absolute: words.title });
      expect(metadata.description).toBe(words.description);
      expect(metadata.alternates?.canonical).toBe(PREFIX[locale] || "/");
      const languages = metadata.alternates?.languages as Record<string, string>;
      for (const other of LOCALES) expect(languages[HTML_LANG[other]]).toBe(PREFIX[other] || "/");
      expect(metadata.openGraph).toMatchObject({ title: words.title, description: words.description });
    }
  });

  it("offers a share image only once the site has an address to put under it", () => {
    // In the tests, as on a machine where nothing is configured, there is no address.
    expect(SITE.url).toBeNull();
    for (const locale of LOCALES) {
      const metadata = homeMetadata(locale);
      expect((metadata.openGraph as { images?: unknown }).images).toBeUndefined();
      expect((metadata.openGraph as { url?: unknown }).url).toBeUndefined();
      expect(metadata.twitter).toMatchObject({ card: "summary" });
    }
    // The picture itself is the size a share card asks for.
    expect(SHARE_IMAGE).toEqual({ url: "/og.jpg", width: 1200, height: 630 });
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
      expect(html).toContain(words.index.light);
      expect(html).toContain(`href="${SITE.classicUrl}${PREFIX[locale]}"`);
      for (const floor of ["projects", "sketches", "lab"] as const) {
        for (const work of worksOf(floor)) {
          expect(html, `${locale} ${work.slug}`).toContain(`/work/${work.slug}"`);
          expect(html, `${locale} ${work.slug}`).toContain(work.problem[locale]);
          expect(html, `${locale} ${work.slug}`).toContain(work.result[locale]);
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
      // Five floors, each under its own name.
      expect(html.match(/data-floor="/g)).toHaveLength(5);
    }
  });

  it("names the person behind it as data, without an address the site does not have", () => {
    for (const locale of LOCALES) {
      const json = personJsonLd(locale);
      expect(json).not.toContain("<");
      const person = JSON.parse(json) as Record<string, unknown>;
      expect(person).toMatchObject({ "@type": "Person", name: SITE.person, sameAs: [OFFICE.github, OFFICE.linkedin] });
      expect(person.worksFor).toMatchObject({ "@type": "Organization", name: SITE.studio, url: SITE.classicUrl });
      expect(person.url).toBeUndefined();
      expect(person.address).toBeUndefined();
    }
  });
});
