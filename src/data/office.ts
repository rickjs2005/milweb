import commits from "./commits.json";

/**
 * What Rick's office shows of him, beyond his networks (src/data/social.ts): the tools he works
 * with, and his year on GitHub.
 */

/**
 * The tools he works with, as the trophies in the office's shelving, from the left. They are the
 * ones his résumé leads with — named in its summary, and again in what he did at every job — in
 * the order of a request's way through a system: the language, what the services are built with,
 * where the data lives, the interface, what it all runs on and in.
 *
 * Source: the résumé the light site publishes (projetos/milweb,
 * public/cv/rick-januario-senior-software-engineer-en.pdf), as read on 1 Dec 2026. `id` is the
 * name of the tool's token (tools/icons); `name` is written under it.
 */
export const STACK = [
  { id: "python", name: "Python" },
  { id: "fastapi", name: "FastAPI" },
  { id: "django", name: "Django" },
  { id: "postgresql", name: "PostgreSQL" },
  { id: "react", name: "React" },
  { id: "typescript", name: "TypeScript" },
  { id: "aws", name: "AWS" },
  { id: "docker", name: "Docker" },
] as const;

/** A year of somebody's public contributions on GitHub, day by day, oldest first. */
export interface CommitYear {
  readonly login: string;
  /** Where it was read from, and on which day (ISO dates throughout). */
  readonly source: string;
  readonly fetched: string;
  readonly from: string;
  readonly to: string;
  /** How many contributions the year had: the sum of `counts`. */
  readonly total: number;
  readonly counts: readonly number[];
  /** GitHub's own five shades for each day, 0 (nothing) to 4. */
  readonly levels: readonly number[];
}

/**
 * Rick's year on GitHub, for the office's wall of commits: his public contribution calendar,
 * as the profile showed it on the day `fetched` names. `npm run commits:sync` brings it up to
 * date (tools/content/commits.mjs); nothing asks GitHub for it while the site runs.
 */
export const COMMITS: CommitYear = { ...commits, levels: [...commits.levels].map(Number) };
