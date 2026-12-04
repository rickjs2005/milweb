import { Archivo, JetBrains_Mono } from "next/font/google";

/**
 * Same two families as milweb.com.br: variable Archivo (the width axis carries the
 * expanded wordmark) and JetBrains Mono for the technical layer.
 */
export const display = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
  axes: ["wdth"],
  display: "swap",
});

export const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  weight: ["400", "500"],
  display: "swap",
});

export const FONT_CLASS = `${display.variable} ${mono.variable}`;
