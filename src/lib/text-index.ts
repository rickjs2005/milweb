/**
 * The building as a page of text (SiteIndex) is a layer of the page with this id. While the scene
 * runs it is read, not seen; it comes up over the scene while the focus is inside it (see
 * `.hq-index:focus-within` in globals.css). These open it for whoever asks for it — the "text
 * version" link of the loading screen and of the menu — and put it away again.
 */
export const TEXT_INDEX_ID = "texto";

/** What had the focus before the page of text was opened: it gets it back when it closes. */
let opener: HTMLElement | null = null;

export function textIndex(): HTMLElement | null {
  return typeof document === "undefined" ? null : document.getElementById(TEXT_INDEX_ID);
}

/** True while the focus is inside the page of text, that is, while it is on the screen. */
export function isTextIndexOpen(): boolean {
  const index = textIndex();
  return index !== null && document.activeElement instanceof Node && index.contains(document.activeElement);
}

/** @param part the part of it to go to (a floor's id), or its top */
export function openTextIndex(part?: string): void {
  const index = textIndex();
  if (!index) return;
  const active = document.activeElement;
  opener = active instanceof HTMLElement && !index.contains(active) ? active : null;
  index.scrollTop = 0;
  index.focus({ preventScroll: true });
  if (part) index.querySelector<HTMLElement>(`[data-floor="${part}"]`)?.scrollIntoView({ block: "start" });
}

export function closeTextIndex(): void {
  const index = textIndex();
  const back = opener;
  opener = null;
  if (back?.isConnected && !index?.contains(back)) {
    back.focus({ preventScroll: true });
    return;
  }
  if (index && document.activeElement instanceof HTMLElement && index.contains(document.activeElement)) document.activeElement.blur();
}
