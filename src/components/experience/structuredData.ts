import { STACK } from "@/data/office";
import { OFFICE, worksOf, type Work } from "@/data/portfolio";
import { SERVICES, servicePath } from "@/data/services";
import { SITE } from "@/data/site";
import { SOCIAL } from "@/data/social";
import { DICTIONARIES } from "@/i18n";
import { HTML_LANG, LOCALES, PREFIX, type Locale } from "@/i18n/config";
import { SHARE_IMAGE } from "@/lib/share";

/**
 * The studio, under the identifier the earlier site at this address gave it in its structured
 * data (`${SITE_URL}/#milweb`): what search engines already know of it stays one studio.
 */
export const ORG_ID = `${SITE.home}/#milweb`;

/** Rick, anchored on the studio's own address, as the earlier site had him. */
export const PERSON_ID = `${SITE.home}/#rick-januario`;

/** How the earlier site spelt him in its structured data: the same person, without the accent. */
const ALTERNATE_NAME = "Rick Januario";

/** A technology counts as something he knows about once it is in this many of his projects. */
const KNOWS_FROM = 5;

/** "Next.js 16", "Tailwind v4", "React 19" are Next.js, Tailwind and React. */
const technology = (name: string) => name.replace(/\s+v?\d+(\.\d+)*$/i, "").trim();

/** The technologies of the projects floor, most used first, each in at least KNOWS_FROM of them. */
export function knownTechnologies(): string[] {
  const count = new Map<string, number>();
  for (const work of worksOf("projects")) {
    for (const name of new Set(work.stack.map(technology))) count.set(name, (count.get(name) ?? 0) + 1);
  }
  const known = [...count]
    .filter(([, times]) => times >= KNOWS_FROM)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]) => name);
  // "GSAP ScrollTrigger" is a part of GSAP, already named.
  return known.filter((name) => !known.some((other) => other !== name && name.startsWith(`${other} `)));
}

/** Where a piece is seen: live where it is, else nowhere (it is shown in the building). */
export function workAddress(work: Work): string | null {
  return work.live ?? null;
}

/** Where this site's pages are, absolutely: its own address once it has one, else the studio's. */
export const SITE_BASE = SITE.url ?? SITE.home;

/**
 * The studio as data, the same on every page: what it is (the light site's own words about it),
 * what it offers (its service pages, src/data/services.ts), how to reach it, in which languages,
 * and its country. Nothing that is not shown: no price, no rating, no street address (it works
 * remotely and has none).
 */
export function studioNode(locale: Locale) {
  const words = DICTIONARIES[locale];
  return {
    "@type": "ProfessionalService",
    "@id": ORG_ID,
    name: SITE.studio,
    url: SITE.home,
    description: OFFICE.about.body[locale],
    ...(OFFICE.headline ? { slogan: OFFICE.headline[locale] } : {}),
    logo: `${SITE_BASE}/icon.svg`,
    image: `${SITE_BASE}${SHARE_IMAGE.url}`,
    founder: { "@id": PERSON_ID },
    email: OFFICE.email,
    address: { "@type": "PostalAddress", addressCountry: "BR" },
    knowsLanguage: LOCALES.map((code) => HTML_LANG[code]),
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "sales",
      email: OFFICE.email,
      ...(SOCIAL.whatsapp ? { url: SOCIAL.whatsapp } : {}),
      availableLanguage: LOCALES.map((code) => HTML_LANG[code]),
    },
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: words.light.sections.services,
      itemListElement: SERVICES.map((service) => {
        const url = `${SITE_BASE}${servicePath(service, locale)}`;
        return { "@type": "Offer", itemOffered: { "@type": "Service", "@id": `${url}#service`, name: service.label[locale], url } };
      }),
    },
    ...(SOCIAL.instagram ? { sameAs: [SOCIAL.instagram] } : {}),
  };
}

/** Rick as data: his work, his profiles, and the tools he works with (his résumé's, then his projects'). */
export function personNode(locale: Locale) {
  const words = DICTIONARIES[locale];
  const personal = [OFFICE.github, OFFICE.linkedin, SOCIAL.youtube].filter((url): url is string => Boolean(url));
  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: SITE.person,
    alternateName: ALTERNATE_NAME,
    jobTitle: OFFICE.role[locale],
    description: `${OFFICE.role[locale]} · ${OFFICE.location[locale]} · ${words.index.founder}`,
    email: `mailto:${OFFICE.email}`,
    worksFor: { "@id": ORG_ID },
    sameAs: personal,
    knowsAbout: [...new Set([...STACK.map((tool) => tool.name), ...knownTechnologies()])],
  };
}

/**
 * What the page is about, as data: the studio, the person, this site and this page, and the
 * pieces of the projects floor (the work a client hires him for; the sketch room's studies of
 * other people's brands stay out of it). Only what the page shows and the portfolio states:
 * no rating, no price, no review, no street address — the studio works remotely and has none.
 * The site's own address goes in only once it has one (NEXT_PUBLIC_SITE_URL).
 */
export function structuredData(locale: Locale): string {
  const words = DICTIONARIES[locale];
  const home = SITE.url ? `${SITE.url}${PREFIX[locale] || "/"}` : null;
  const websiteId = SITE.url ? `${SITE.url}/#website` : null;

  const studio = studioNode(locale);
  const person = personNode(locale);

  const website = websiteId
    ? {
        "@type": "WebSite",
        "@id": websiteId,
        url: `${SITE.url}/`,
        name: SITE.name,
        alternateName: DICTIONARIES.pt.index.name,
        inLanguage: LOCALES.map((code) => HTML_LANG[code]),
        publisher: { "@id": ORG_ID },
        author: { "@id": PERSON_ID },
      }
    : null;

  const works = worksOf("projects");
  const page = {
    "@type": "WebPage",
    ...(home ? { "@id": `${home}#page`, url: home } : {}),
    name: words.meta.title,
    description: words.meta.description,
    inLanguage: HTML_LANG[locale],
    ...(websiteId ? { isPartOf: { "@id": websiteId } } : {}),
    about: { "@id": PERSON_ID },
    mainEntity: {
      "@type": "ItemList",
      name: words.floors.projects.name,
      numberOfItems: works.length,
      itemListElement: works.map((work, at) => {
        const address = workAddress(work);
        return {
          "@type": "ListItem",
          position: at + 1,
          item: {
            "@type": "CreativeWork",
            name: work.title,
            description: work.tagline[locale],
            ...(address ? { url: address } : {}),
            ...(work.year ? { dateCreated: String(work.year) } : {}),
            keywords: work.stack.join(", "),
            creator: { "@id": PERSON_ID },
          },
        };
      }),
    },
  };

  const data = { "@context": "https://schema.org", "@graph": [studio, person, ...(website ? [website] : []), page] };
  // A "<" inside the JSON must not be able to close the script element it sits in.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
