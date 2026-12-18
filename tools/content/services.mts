/**
 * The light site's service pages (projetos/milweb, src/lib/services.ts), copied into
 * src/data/services.json with the address each one had in each language (src/i18n/routing.ts):
 * the building had them redirect to its door; the Light version shows them again, at the same
 * addresses, so an old link or a search result lands on the page it was for.
 *
 *   npm run content:services
 *
 * Nothing is rewritten here: the words are the light site's. Its icons are left behind (the
 * pages here are drawn without them).
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SERVICES } from "../../../milweb/src/lib/services";
import { ROUTES } from "../../../milweb/src/i18n/routing";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, "../../src/data/services.json");

const services = SERVICES.map((service) => {
  const route = ROUTES[service.slug as keyof typeof ROUTES];
  if (!route) throw new Error(`The light site has no address for the service "${service.slug}".`);
  return {
    slug: service.slug,
    path: { pt: route.pt, en: route.en, es: route.es },
    label: service.label,
    metaTitle: service.metaTitle,
    metaDescription: service.metaDescription,
    eyebrow: service.eyebrow,
    title: service.title,
    titleHighlight: service.titleHighlight,
    sub: service.sub,
    benefits: service.benefits.map(({ title, desc }) => ({ title, desc })),
    steps: service.steps.map(({ title, desc }) => ({ title, desc })),
    faq: service.faq.map(({ q, a }) => ({ q, a })),
    ctaWhats: service.ctaWhats,
  };
});

writeFileSync(out, `${JSON.stringify(services, null, 2)}\n`);
console.log(`${services.length} service pages → ${path.relative(process.cwd(), out)}`);
