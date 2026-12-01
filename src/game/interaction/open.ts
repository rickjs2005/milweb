import { isNetworkId, socialUrl } from "@/data/social";
import { useInteraction } from "@/store/interaction";
import type { Interactable } from "./interactables";

/**
 * Opens what a social object leads to, in another tab, and tells the scene it was used.
 *
 * It has to be called straight from the visitor's own key, click or tap: a browser lets only
 * those open a tab. That is why this is not done from the game's frame, like everything else a
 * key does in the building.
 *
 * @param message what a WhatsApp conversation starts with (the visitor still has to send it)
 * @returns false when the thing leads nowhere yet (no address), or is not a social object
 */
export function openSocial(target: Interactable, message: string): boolean {
  if (target.kind !== "social" || !isNetworkId(target.slug)) return false;
  const url = socialUrl(target.slug, message);
  if (!url) return false;
  // No opener, no referrer: the page that opens knows nothing of this one.
  window.open(url, "_blank", "noopener,noreferrer");
  useInteraction.getState().markOpened(target);
  return true;
}
