import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SITE } from "@/data/site";
import { HTML_LANG, type Locale } from "@/i18n/config";
import { FONT_CLASS } from "@/lib/fonts";

/**
 * What every page of the site shares: the document itself. There are three root layouts, one
 * per language (see app/(pt), app/(en), app/(es)), so the server already writes the right
 * `lang` — a crawler or a screen reader does not have to wait for JavaScript to learn which
 * language the page is in. Each of them is this shell with its own locale.
 */
export const rootMetadata: Metadata = {
  // Absolute addresses (canonical, hreflang, the share image) are built on this, when it exists.
  ...(SITE.url ? { metadataBase: new URL(SITE.url) } : {}),
  title: {
    default: "MilWeb Headquarters",
    template: "%s — MilWeb Headquarters",
  },
  applicationName: "MilWeb Headquarters",
};

export const rootViewport: Viewport = {
  themeColor: "#100f0e",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export function RootShell({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <html lang={HTML_LANG[locale]} className={`${FONT_CLASS} h-full`}>
      <body className="min-h-full bg-ink text-paper">{children}</body>
    </html>
  );
}
