"use client";

import type { ReactNode } from "react";
import { rememberExperience, type ExperienceMode } from "@/lib/experience-mode";

interface ExperienceLinkProps {
  /** Where it leads: the building in 3D, or the Light version. */
  to: ExperienceMode;
  href: string;
  className?: string;
  testId?: string;
  hrefLang?: string;
  children: ReactNode;
}

/**
 * A link from one experience to the other. Following it is the visitor's choice, so it is
 * remembered before the page goes (see lib/experience-mode). A plain link underneath: it works
 * before the script has run, and a middle click opens a tab without changing anything.
 */
export function ExperienceLink({ to, href, className, testId, hrefLang, children }: ExperienceLinkProps) {
  return (
    <a
      href={href}
      hrefLang={hrefLang}
      className={className}
      data-testid={testId}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        rememberExperience(to);
      }}
    >
      {children}
    </a>
  );
}
