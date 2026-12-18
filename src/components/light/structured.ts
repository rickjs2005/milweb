import { ORG_ID, PERSON_ID, SITE_BASE, personNode, studioNode } from "@/components/experience/structuredData";
import { LOUNGE_ANSWERS, LOUNGE_QUESTIONS } from "@/data/lounge";
import type { Work } from "@/data/portfolio";
import { servicePath, type Service } from "@/data/services";
import { SITE } from "@/data/site";
import { DICTIONARIES } from "@/i18n";
import { HTML_LANG, type Locale } from "@/i18n/config";
import { LIGHT_PATH } from "@/lib/experience-mode";
import { CLIENT_WORK, FEATURED_WORK } from "./work";

/**
 * The Light pages as data: the same studio and person as the building's pages (one entity, one
 * identifier), the page itself, and what it shows — on the Light page the work made for clients
 * and the answers before hiring, on a service page the service, its questions and its place
 * under the studio. Only what the page shows, word for word: the questions are the ones on the
 * page, the answers the ones under them.
 */

const WEBSITE_ID = `${SITE_BASE}/#website`;

/** JSON for a script element: a "<" inside it must not be able to close the element. */
const serialize = (graph: object[]) => JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");

const faq = (url: string, pairs: readonly { question: string; answer: string }[]) => ({
  "@type": "FAQPage",
  "@id": `${url}#faq`,
  mainEntity: pairs.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
});

const creativeWork = (work: Work, locale: Locale) => ({
  "@type": "CreativeWork",
  name: work.title,
  description: work.tagline[locale],
  ...(work.live ? { url: work.live } : {}),
  ...(work.year ? { dateCreated: String(work.year) } : {}),
  creator: { "@id": ORG_ID },
});

export function lightStructuredData(locale: Locale): string {
  const words = DICTIONARIES[locale];
  const url = `${SITE_BASE}${LIGHT_PATH[locale]}`;
  const shown = [...(FEATURED_WORK ? [FEATURED_WORK] : []), ...CLIENT_WORK];
  const answers = LOUNGE_QUESTIONS.flatMap((question) => {
    const { text, steps } = LOUNGE_ANSWERS[question];
    const answer = text
      ? text[locale]
      : steps.map((step) => `${step.n} ${step.title[locale]}: ${step.description[locale]}`).join(" ");
    return answer ? [{ question: words.lounge.questions[question], answer }] : [];
  });
  return serialize([
    studioNode(locale),
    personNode(locale),
    {
      "@type": "WebPage",
      "@id": `${url}#page`,
      url,
      name: words.light.meta.title,
      description: words.light.meta.description,
      inLanguage: HTML_LANG[locale],
      isPartOf: { "@id": WEBSITE_ID },
      about: { "@id": ORG_ID },
      author: { "@id": PERSON_ID },
      mainEntity: {
        "@type": "ItemList",
        name: words.light.work.title,
        numberOfItems: shown.length,
        itemListElement: shown.map((work, at) => ({ "@type": "ListItem", position: at + 1, item: creativeWork(work, locale) })),
      },
    },
    faq(url, answers),
  ]);
}

export function serviceStructuredData(service: Service, locale: Locale): string {
  const url = `${SITE_BASE}${servicePath(service, locale)}`;
  return serialize([
    studioNode(locale),
    {
      "@type": "Service",
      "@id": `${url}#service`,
      name: service.label[locale],
      serviceType: service.label[locale],
      description: service.metaDescription[locale],
      url,
      provider: { "@id": ORG_ID },
    },
    {
      "@type": "WebPage",
      "@id": `${url}#page`,
      url,
      name: service.metaTitle[locale],
      description: service.metaDescription[locale],
      inLanguage: HTML_LANG[locale],
      isPartOf: { "@id": WEBSITE_ID },
      mainEntity: { "@id": `${url}#service` },
      breadcrumb: { "@id": `${url}#breadcrumb` },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${url}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE.studio, item: `${SITE_BASE}${LIGHT_PATH[locale]}` },
        { "@type": "ListItem", position: 2, name: service.label[locale], item: url },
      ],
    },
    faq(
      url,
      service.faq.map((pair) => ({ question: pair.q[locale], answer: pair.a[locale] })),
    ),
  ]);
}
