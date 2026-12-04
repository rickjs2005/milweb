/**
 * What the visitor asked to be called. It is typed by a stranger and comes back out of
 * localStorage, so it is cleaned on the way in and on the way back: letters, digits, spaces
 * and the three marks a name can carry, at most VISITOR_NAME_MAX characters. It never leaves
 * the browser: the building greets with it, and the message the visitor may choose to send from
 * the office starts with it.
 */
export const VISITOR_NAME_MAX = 24;

const NOT_A_NAME = /[^\p{L}\p{M}\p{N} .'’-]/gu;

/** What is typed, while it is being typed: cleaned and cut, with the space at its end kept. */
export function typedVisitorName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  // Any white space is a space; what is not part of a name goes; and what that leaves is tidied.
  const cleaned = raw.normalize("NFC").replace(/\s+/g, " ").replace(NOT_A_NAME, "").replace(/ +/g, " ").replace(/^ /, "");
  return [...cleaned].slice(0, VISITOR_NAME_MAX).join("");
}

/** The name as it is kept and said: `typedVisitorName`, without a space at either end. */
export function cleanVisitorName(raw: unknown): string {
  return typedVisitorName(raw).trim();
}
