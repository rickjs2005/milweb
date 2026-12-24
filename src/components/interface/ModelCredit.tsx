import { BRAIN_MODEL, MACAW_MODEL } from "@/data/models";

const link = (href: string, text: string) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="hq-link">
    {text}
  </a>
);

/**
 * The credit of somebody else's work that the building uses, as its licence asks: the work and its
 * link, its author, the licence, and what MilWeb changed — the sketch room's macaw's, in its panel and
 * in the text version, unless told of another (the surface of the Neural Core's brain).
 */
export function ModelCredit({ words, model = MACAW_MODEL, className = "", testId }: { words: { label: string; by: string; under: string; adapted: string }; model?: typeof MACAW_MODEL | typeof BRAIN_MODEL; className?: string; testId: string }) {
  return (
    <p className={className} data-testid={testId}>
      {words.label} {link(model.url, model.title)}, {words.by} {link(model.authorUrl, model.author)}, {words.under} {link(model.licenceUrl, model.licence)}. {words.adapted}
    </p>
  );
}
