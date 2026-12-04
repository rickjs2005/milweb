import type { Interactable } from "@/game/interaction/interactables";
import { pointing } from "@/game/interaction/pointing";
import { isInteractKey, type InputState } from "./InputState";

/** The building as a page of text (SiteIndex): while the keyboard is in it, it is a document. */
const READING = ".hq-index";

/**
 * True when the keys belong to something other than the game: a field being typed in, or the
 * page of text, where the arrows scroll and Enter follows a link.
 */
const isTyping = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest(READING)) return true;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
};

/**
 * Feeds the keyboard into an InputState. Uses physical key positions (`event.code`), so
 * W-A-S-D is where the hand expects it on any layout. Keys are dropped when the window loses
 * focus: nobody keeps walking because Alt-Tab swallowed a key-up.
 */
export function bindKeyboard(input: InputState): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
    // Space and arrows would otherwise scroll, and Enter would re-press a focused button.
    if (input.keyDown(event.code, event.repeat)) event.preventDefault();
  };
  const onKeyUp = (event: KeyboardEvent) => {
    input.keyUp(event.code);
  };
  const release = () => input.releaseAll();
  // Walking into the page of text with a key held: its key-up will be the document's, not ours.
  const onFocusIn = (event: FocusEvent) => {
    if (event.target instanceof HTMLElement && event.target.closest(READING)) input.releaseAll();
  };
  const onVisibility = () => {
    if (document.hidden) input.releaseAll();
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", release);
  document.addEventListener("focusin", onFocusIn);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    document.removeEventListener("focusin", onFocusIn);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", release);
    document.removeEventListener("visibilitychange", onVisibility);
    input.releaseAll();
  };
}

/** Pointer capture fails for pointers the browser no longer tracks; losing it is harmless. */
export function capture(element: Element, pointerId: number): void {
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // The drag still works while the pointer stays over the element.
  }
}

/**
 * With the mouse held by the scene, a pixel of its travel turns the view this much of what a
 * dragged pixel does: a hand slides a mouse across a desk much further than it drags a picture.
 */
export const HELD_REACH = 0.6;
/**
 * Browsers now and then report one absurd jump of a held mouse (the cursor being put back in
 * the middle of the window). No hand travels this far between two events.
 */
const HELD_JUMP = 150;

/** What `bindPointerLook` hands back: the way to lend the cursor to a panel, and to let go. */
export interface PointerLook {
  /** Gives the cursor back for as long as something else needs it (a panel is open). */
  pause(): void;
  /** Takes the mouse again, if it was held when `pause` was called. */
  resume(): void;
  dispose(): void;
}

/** Asks the browser to hand the mouse to `element`. A refusal is not an error: dragging still works. */
function hold(element: Element): void {
  try {
    const pending = element.requestPointerLock() as Promise<void> | undefined;
    pending?.catch?.(() => {});
  } catch {
    // An older browser, or one that will not lock now.
  }
}

/**
 * Looking around, and turning with it (the character follows the view: see PlayerMotor).
 *
 * A mouse: one click on the scene and the scene holds it. From then on moving the mouse turns
 * the view, with no button down, as in a first-person game; Esc gives the cursor back (that is
 * the browser's own rule) and another click takes it again. Where the browser will not lock,
 * and with the right button anywhere, dragging turns the view instead.
 *
 * A finger: drag on the scene. One pointer at a time owns the look; others (a thumb on the
 * stick) are left alone. The wheel zooms either way.
 *
 * @param onHeld told whenever the scene takes or loses the mouse
 * @param claimed asked on a left press: true when the press is on something of the scene that a
 *   click uses (see `bindPointing`), and so is neither a hold of the mouse nor a drag
 */
export function bindPointerLook(
  input: InputState,
  surface: HTMLElement,
  onHeld: (held: boolean) => void = () => {},
  claimed: () => boolean = () => false,
): PointerLook {
  let looking: number | null = null;
  let lastX = 0;
  let lastY = 0;
  /** The canvas that holds the mouse, while it does. */
  let holder: Element | null = null;
  /** The canvas to take the mouse back with, after a pause that took it away. */
  let lent: Element | null = null;

  const stopDragging = () => {
    if (looking !== null && surface.hasPointerCapture(looking)) surface.releasePointerCapture(looking);
    looking = null;
    delete surface.dataset.looking;
  };

  const onPointerDown = (event: PointerEvent) => {
    // Only the scene itself: the interface on top of it keeps its own clicks.
    if (holder || looking !== null || !(event.target instanceof HTMLCanvasElement)) return;
    if (event.pointerType === "mouse" && event.button !== 0 && event.button !== 2) return;
    if (event.pointerType === "mouse" && event.button === 0 && claimed()) return;
    looking = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    capture(surface, event.pointerId);
    surface.dataset.looking = "true";
    // Until the browser answers (and if it refuses) this press is a drag like any other.
    if (event.pointerType === "mouse" && event.button === 0) hold(event.target);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (holder) {
      if (event.pointerType !== "mouse") return;
      const { movementX, movementY } = event;
      if (Math.abs(movementX) > HELD_JUMP || Math.abs(movementY) > HELD_JUMP) return;
      input.addLook(movementX * HELD_REACH, movementY * HELD_REACH);
      return;
    }
    if (event.pointerId !== looking) return;
    // A finger covers less screen than a mouse does a desk: give touch a little more reach.
    const reach = event.pointerType === "touch" ? 1.5 : 1;
    input.addLook((event.clientX - lastX) * reach, (event.clientY - lastY) * reach);
    lastX = event.clientX;
    lastY = event.clientY;
  };
  const onPointerEnd = (event: PointerEvent) => {
    if (event.pointerId !== looking) return;
    stopDragging();
  };
  const onHoldChange = () => {
    const now = document.pointerLockElement;
    const mine = now !== null && surface.contains(now) ? now : null;
    if (mine === holder) return;
    holder = mine;
    if (mine) {
      stopDragging();
      surface.dataset.pointer = "held";
    } else {
      delete surface.dataset.pointer;
    }
    onHeld(mine !== null);
  };
  const onWheel = (event: WheelEvent) => {
    if (!(event.target instanceof HTMLCanvasElement)) return;
    event.preventDefault();
    // Mice report ~100 per notch, trackpads a stream of small values: both end up near 1 per gesture step.
    input.addZoom(Math.max(-3, Math.min(3, event.deltaY / 100)));
  };
  const onContextMenu = (event: MouseEvent) => {
    if (event.target instanceof HTMLCanvasElement) event.preventDefault();
  };

  surface.addEventListener("pointerdown", onPointerDown);
  surface.addEventListener("pointermove", onPointerMove);
  surface.addEventListener("pointerup", onPointerEnd);
  surface.addEventListener("pointercancel", onPointerEnd);
  surface.addEventListener("wheel", onWheel, { passive: false });
  surface.addEventListener("contextmenu", onContextMenu);
  document.addEventListener("pointerlockchange", onHoldChange);
  return {
    pause() {
      if (!holder) return;
      lent = holder;
      document.exitPointerLock();
    },
    resume() {
      const element = lent;
      lent = null;
      // The mouse was let go by the page, not by the visitor's Esc: browsers that follow the
      // specification give it back without another click. One that does not just leaves the
      // cursor free, and a click takes the mouse again.
      if (element && !holder && element.isConnected) hold(element);
    },
    dispose() {
      surface.removeEventListener("pointerdown", onPointerDown);
      surface.removeEventListener("pointermove", onPointerMove);
      surface.removeEventListener("pointerup", onPointerEnd);
      surface.removeEventListener("pointercancel", onPointerEnd);
      surface.removeEventListener("wheel", onWheel);
      surface.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("pointerlockchange", onHoldChange);
      lent = null;
      if (holder) {
        holder = null;
        document.exitPointerLock();
        onHeld(false);
      }
      delete surface.dataset.looking;
      delete surface.dataset.pointer;
    },
  };
}

/** A finger that comes up this near where it went down (CSS pixels), this soon (ms), tapped. */
const TAP = { travel: 12, time: 350 };

/**
 * Pointing at the things of the scene that a click uses — those that lead to Rick's networks —
 * and using them. It only reports: where a free mouse is over the scene, where a finger tapped
 * it (`pointing`; the world's director casts the ray, once a frame, and writes back what is
 * under it), and the moments something is to be used:
 *
 *   a click on a thing the mouse is over      that thing
 *   a click with the mouse held by the scene  whatever is within reach (null)
 *   the key that uses things                  whatever is pointed at or within reach (null)
 *
 * `onUse` is called inside the event itself, never later: what it does is open a tab, and a
 * browser lets only the visitor's own gesture do that. A finger does not use a thing by tapping
 * it — a tap could as easily be the start of a look around: it points, and the card that comes
 * up carries the link.
 *
 * @returns how to unbind
 */
export function bindPointing(surface: HTMLElement, onUse: (pointedAt: Interactable | null) => void): () => void {
  let heldAtPress = false;
  let finger: { id: number; x: number; y: number; at: number } | null = null;

  const toScene = (canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
    const box = canvas.getBoundingClientRect();
    return { x: ((clientX - box.left) / box.width) * 2 - 1, y: 1 - ((clientY - box.top) / box.height) * 2 };
  };
  const away = () => {
    pointing.at = null;
    pointing.onCard = false;
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    if (document.pointerLockElement) return away();
    const target = event.target;
    if (target instanceof HTMLCanvasElement) {
      pointing.at = toScene(target, event.clientX, event.clientY);
      pointing.onCard = false;
    } else if (target instanceof Element && target.closest("[data-social-card]")) {
      // From the thing onto the card that says where it leads: the card stays.
      pointing.onCard = pointing.shown !== null;
    } else {
      away();
    }
  };
  const onPointerDown = (event: PointerEvent) => {
    heldAtPress = document.pointerLockElement !== null;
    if (event.pointerType === "touch" && event.target instanceof HTMLCanvasElement) {
      finger = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp };
    }
  };
  const onPointerUp = (event: PointerEvent) => {
    if (!finger || event.pointerId !== finger.id) return;
    const { x, y, at } = finger;
    finger = null;
    const canvas = surface.querySelector("canvas");
    const still = Math.hypot(event.clientX - x, event.clientY - y) <= TAP.travel;
    if (canvas && still && event.timeStamp - at <= TAP.time) pointing.tap = toScene(canvas, event.clientX, event.clientY);
  };
  const onPointerCancel = (event: PointerEvent) => {
    if (finger && event.pointerId === finger.id) finger = null;
  };
  const onClick = (event: MouseEvent) => {
    if (event.button !== 0 || !(event.target instanceof HTMLCanvasElement)) return;
    if ((event as PointerEvent).pointerType === "touch") return;
    // The click that hands the mouse to the scene is not a click on anything.
    if (heldAtPress) onUse(null);
    else if (pointing.hovered && !document.pointerLockElement) onUse(pointing.hovered);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
    if (isInteractKey(event.code)) onUse(null);
  };

  surface.addEventListener("pointermove", onPointerMove);
  surface.addEventListener("pointerleave", away);
  surface.addEventListener("pointerdown", onPointerDown);
  surface.addEventListener("pointerup", onPointerUp);
  surface.addEventListener("pointercancel", onPointerCancel);
  surface.addEventListener("click", onClick);
  window.addEventListener("keydown", onKeyDown);
  return () => {
    surface.removeEventListener("pointermove", onPointerMove);
    surface.removeEventListener("pointerleave", away);
    surface.removeEventListener("pointerdown", onPointerDown);
    surface.removeEventListener("pointerup", onPointerUp);
    surface.removeEventListener("pointercancel", onPointerCancel);
    surface.removeEventListener("click", onClick);
    window.removeEventListener("keydown", onKeyDown);
    pointing.reset();
  };
}
