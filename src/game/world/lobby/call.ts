import { interactableById } from "@/game/interaction/interactables";
import { useInteraction } from "@/store/interaction";
import { useLobby } from "@/store/lobby";

/**
 * Begins a conversation with whoever receives in the lobby: the visitor has come to her and used the key, or called her
 * from the menu. It is only ever begun by them. What she says first depends on that, and on what they have done since.
 */
export function callReception(from: "near" | "menu" = "near"): void {
  const her = interactableById("reception");
  if (!her || useInteraction.getState().panel?.kind === "reception") return;
  useLobby.getState().greet(from);
  useInteraction.getState().use(her);
}
