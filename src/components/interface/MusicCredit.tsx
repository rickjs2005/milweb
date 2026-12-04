import { MUSIC } from "@/data/music";

const link = (href: string, text: string) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="hq-link">
    {text}
  </a>
);

/**
 * The recording's credit, as its licence asks: what it is, who made it, under which licence —
 * under the music's switch, and in the text version. Nothing while there is no music.
 */
export function MusicCredit({ label, className = "", testId }: { label: string; className?: string; testId: string }) {
  if (!MUSIC) return null;
  return (
    <p className={className} data-testid={testId}>
      {label} {link(MUSIC.url, MUSIC.title)} · {MUSIC.author}
      {MUSIC.licence && <> · {MUSIC.licenceUrl ? link(MUSIC.licenceUrl, MUSIC.licence) : MUSIC.licence}</>}
    </p>
  );
}
