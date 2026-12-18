import { workAddress } from "@/components/experience/structuredData";
import { CLIPS, FILMS, OFFICE, worksOf, type Work } from "@/data/portfolio";
import { LOUNGE_ANSWERS, LOUNGE_QUESTIONS } from "@/data/lounge";
import { SITE } from "@/data/site";
import { SOCIAL } from "@/data/social";
import { DICTIONARIES } from "@/i18n";
import { DEFAULT_LOCALE, PREFIX } from "@/i18n/config";
import { LIGHT_PATH } from "@/lib/experience-mode";
import { SERVICES, servicePath } from "@/data/services";

/** An address of this site: absolute once the site has one, else as the page links it. */
const here = (path: string) => (SITE.url ? `${SITE.url}${path}` : path);

/** A title inside a Markdown link's brackets. */
const label = (text: string) => text.replace(/([[\]])/g, "\\$1");

/** One line, however the source broke it. */
const line = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * The building as a short Markdown file, after the llms.txt proposal (llmstxt.org): what it is,
 * who is behind it, how to reach him, what he answers before a job, and the pieces on each
 * floor with where each one is seen. For a language model that reads the site on somebody's
 * behalf, without running the scene.
 *
 * It says nothing the pages do not: every sentence is the interface's own or the light site's
 * (portfolio.json, services.json), starting with the services and their pages, in the language of the root, Portuguese. Studies of other people's brands
 * and the films come under "Optional", as the proposal names what may be skipped.
 */
export function llmsText(): string {
  const locale = DEFAULT_LOCALE;
  const words = DICTIONARIES[locale];
  const { index, contact, floors, walls, lounge, film } = words;
  const out: string[] = [];

  out.push(`# ${index.name} (${SITE.name})`, "");
  out.push(`> ${words.meta.description}`, "");
  out.push(`${SITE.person} · ${OFFICE.role[locale]} · ${OFFICE.location[locale]} · ${index.founder}.`);
  if (OFFICE.headline) out.push(OFFICE.headline[locale]);
  out.push("");
  out.push(index.intro);
  out.push(`Versões: [Português](${here(PREFIX.pt || "/")}) · [English](${here(PREFIX.en)}) · [Español](${here(PREFIX.es)}).`);
  // The same studio as one page of text, with no 3D: the quickest read of everything here.
  out.push(
    `${words.light.name}: [Português](${here(LIGHT_PATH.pt)}) · [English](${here(LIGHT_PATH.en)}) · [Español](${here(LIGHT_PATH.es)}).`,
    "",
  );

  // What the studio is hired for, each with its own page: the first thing an answer engine needs.
  out.push(`## ${words.light.sections.services}`, "");
  for (const service of SERVICES) out.push(`- [${label(service.label[locale])}](${here(servicePath(service, locale))}): ${line(service.metaDescription[locale])}`);
  out.push("");

  out.push(`## ${floors.office.name}`, "");
  out.push(`- [${contact.whatsapp}](https://wa.me/${OFFICE.whatsapp})`);
  out.push(`- [${contact.email}](mailto:${OFFICE.email})`);
  out.push(`- [LinkedIn](${OFFICE.linkedin})`);
  out.push(`- [GitHub](${OFFICE.github})`);
  if (SOCIAL.instagram) out.push(`- [Instagram](${SOCIAL.instagram})`);
  if (SOCIAL.youtube) out.push(`- [YouTube](${SOCIAL.youtube})`);
  out.push("");

  out.push(`## ${contact.delivers}`, "");
  for (const item of OFFICE.deliverables) out.push(`- **${item.title[locale]}**: ${line(item.description[locale])}`);
  out.push("");

  out.push(`## ${index.questions}`, "");
  for (const question of LOUNGE_QUESTIONS) {
    const { text, steps } = LOUNGE_ANSWERS[question];
    if (!text && steps.length === 0) continue;
    out.push(`### ${lounge.questions[question]}`, "");
    if (text) out.push(line(text[locale]), "");
    for (const step of steps) out.push(`${step.n}. **${step.title[locale]}**: ${line(step.description[locale])}`);
    if (steps.length > 0) out.push("");
  }

  const piece = (work: Work) => {
    const address = workAddress(work);
    const name = address ? `[${label(work.title)}](${address})` : label(work.title);
    const facts = [work.status?.[locale], work.year ? String(work.year) : null, work.stack.join(", ")].filter(Boolean).join(" · ");
    const concept = work.unofficial ? ` (${walls.concept})` : "";
    return `- ${name}: ${line(work.tagline[locale])}${concept}${facts ? ` — ${facts}` : ""}`;
  };

  out.push(`## ${floors.projects.name}`, "");
  out.push(line(floors.projects.line), "");
  for (const work of worksOf("projects")) out.push(piece(work));
  out.push("");

  out.push(`## ${floors.lab.name}`, "");
  out.push(line(floors.lab.line), "");
  for (const work of worksOf("lab")) out.push(piece(work));
  out.push("");

  out.push("## Optional", "");
  out.push(`### ${floors.sketches.name}`, "");
  out.push(line(floors.sketches.line), "");
  for (const work of worksOf("sketches")) out.push(piece(work));
  out.push("");
  out.push(`### ${floors.media.name}`, "");
  out.push(line(floors.media.line), "");
  for (const clip of CLIPS) {
    const name = clip.video ? `[${label(clip.title[locale])}](${here(clip.video)})` : label(clip.title[locale]);
    out.push(`- ${name}: ${line(clip.description[locale])}${clip.unofficial ? ` (${walls.concept})` : ""}`);
  }
  out.push("", `${film.skill} [${FILMS.skill.name}](${FILMS.skill.url}).`);

  return `${out.join("\n").trimEnd()}\n`;
}
