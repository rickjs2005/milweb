"use client";

import { useDictionary } from "@/i18n/LocaleProvider";

interface WordmarkProps {
  /** "plate" is the small corner signature; "monument" fills the page shown when there is no 3D. */
  variant?: "plate" | "monument";
  className?: string;
}

/**
 * The name is the same everywhere; the word beside it is said in the page's language. Outside a
 * LocaleProvider (the 404) that is Portuguese, the language of the root.
 */
export function Wordmark({ variant = "plate", className = "" }: WordmarkProps) {
  const { place } = useDictionary().brand;

  if (variant === "monument") {
    return (
      <div className={className}>
        <p className="hq-wordmark text-[clamp(3.6rem,15.5vw,15rem)] text-paper">MilWeb</p>
        <p className="hq-label mt-5 pl-[0.4em] text-ash sm:mt-7">{place}</p>
      </div>
    );
  }

  return (
    <div className={`flex items-baseline gap-3 ${className}`}>
      <span className="hq-wordmark text-[1.15rem] text-paper">MilWeb</span>
      <span className="hq-label text-ash">{place}</span>
    </div>
  );
}
