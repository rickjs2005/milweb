"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { DEFAULT_LOCALE, HTML_LANG, type Locale } from "./config";
import { DICTIONARIES } from "./index";
import type { Dictionary } from "./types";

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

/** Says which language this page is in. The page knows it from its own address. */
export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  // The document is served as Portuguese (the root's language); the other two say so here.
  useEffect(() => {
    document.documentElement.lang = HTML_LANG[locale];
  }, [locale]);
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

export const useLocale = (): Locale => useContext(LocaleContext);
export const useDictionary = (): Dictionary => DICTIONARIES[useContext(LocaleContext)];
