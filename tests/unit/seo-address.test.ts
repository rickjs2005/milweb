import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/*
 * The day the site gets its address (NEXT_PUBLIC_SITE_URL), everything that needs one turns on
 * by itself: the sitemap, the robots file's pointer to it, absolute canonical addresses, the
 * share picture, the site in the structured data and absolute links in /llms.txt. The address
 * here is an example, never written anywhere else: the real one is Rick's to choose.
 */
const ADDRESS = "https://sede.exemplo.test";

type Node = Record<string, unknown> & { "@type": string };

describe("once the site has an address", () => {
  beforeAll(() => {
    // With a slash at the end, as it might be typed: the site takes it off.
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", `${ADDRESS}/`);
    vi.resetModules();
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("lists the three versions in the sitemap, each naming the others, and points robots at it", async () => {
    const { default: sitemap } = await import("@/app/sitemap");
    const { default: robots } = await import("@/app/robots");
    const all = sitemap();
    // Then the Light version's three, the same way (lib/experience-mode).
    expect(all.map((entry) => entry.url)).toEqual([
      `${ADDRESS}/`,
      `${ADDRESS}/en`,
      `${ADDRESS}/es`,
      `${ADDRESS}/light`,
      `${ADDRESS}/en/light`,
      `${ADDRESS}/es/light`,
    ]);
    for (const entry of all.slice(3)) {
      expect(entry.alternates?.languages).toEqual({
        "pt-BR": `${ADDRESS}/light`,
        en: `${ADDRESS}/en/light`,
        es: `${ADDRESS}/es/light`,
        "x-default": `${ADDRESS}/light`,
      });
    }
    const entries = all.slice(0, 3);
    for (const entry of entries) {
      expect(entry.alternates?.languages).toEqual({
        "pt-BR": `${ADDRESS}/`,
        en: `${ADDRESS}/en`,
        es: `${ADDRESS}/es`,
        "x-default": `${ADDRESS}/`,
      });
      // A date only where there is a real change to date: none is invented.
      expect(entry.lastModified).toBeUndefined();
    }
    expect(robots()).toMatchObject({ rules: [{ userAgent: "*", allow: "/" }], sitemap: `${ADDRESS}/sitemap.xml` });
  });

  it("builds absolute addresses on it and offers the share picture", async () => {
    // The typefaces come from next/font, which only the Next.js compiler provides.
    vi.doMock("@/lib/fonts", () => ({ FONT_CLASS: "" }));
    const { rootMetadata } = await import("@/components/experience/RootShell");
    const { homeMetadata, SHARE_IMAGE } = await import("@/components/experience/HomePage");
    expect(rootMetadata.metadataBase?.toString()).toBe(`${ADDRESS}/`);
    const metadata = homeMetadata("en");
    expect(metadata.openGraph).toMatchObject({ url: "/en", images: [{ url: SHARE_IMAGE.url, width: 1200, height: 630 }] });
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image", images: [SHARE_IMAGE.url] });
  });

  it("describes the site and the page under it, and links /llms.txt absolutely", async () => {
    const { structuredData } = await import("@/components/experience/structuredData");
    const graph = (JSON.parse(structuredData("es")) as { "@graph": Node[] })["@graph"];
    expect(graph.find((node) => node["@type"] === "WebSite")).toMatchObject({ "@id": `${ADDRESS}/#website`, url: `${ADDRESS}/` });
    expect(graph.find((node) => node["@type"] === "WebPage")).toMatchObject({
      "@id": `${ADDRESS}/es#page`,
      url: `${ADDRESS}/es`,
      isPartOf: { "@id": `${ADDRESS}/#website` },
    });

    const { llmsText } = await import("@/lib/llms");
    const text = llmsText();
    expect(text).toContain(`[English](${ADDRESS}/en)`);
    expect(text).toContain(`](${ADDRESS}/portfolio/films/`);
  });
});
