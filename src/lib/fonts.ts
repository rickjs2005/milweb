import { Archivo, Caveat, JetBrains_Mono } from "next/font/google";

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

/** The hand that asks the question in a sketch's notebook (the sketch room), and nothing else: it is fetched when one is opened. */
export const hand = Caveat({
  subsets: ["latin"],
  variable: "--font-caveat",
  weight: ["600"],
  display: "swap",
  preload: false,
});

export const FONT_CLASS = `${display.variable} ${mono.variable} ${hand.variable}`;
