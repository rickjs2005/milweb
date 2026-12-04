"use client";

import { useEffect, useRef } from "react";
import { capture } from "@/game/input/bindings";
import { playerInput } from "@/game/input/InputState";
import { useDictionary } from "@/i18n/LocaleProvider";

/** Radius of the stick's travel, in CSS pixels. */
const TRAVEL = 46;

/**
 * Virtual stick for touch screens: push gently to walk, to the rim to run. Everything else
 * on the screen is the look area — dragging the scene turns the camera (see bindPointerLook).
 */
export function TouchControls() {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const label = useDictionary().controls.stick;

  useEffect(() => {
    const element = base.current;
    if (!element) return;
    let pointer: number | null = null;
    let originX = 0;
    let originY = 0;

    const place = (x: number, y: number) => {
      if (knob.current) knob.current.style.transform = `translate(${x}px, ${y}px)`;
    };
    const move = (event: PointerEvent) => {
      let dx = event.clientX - originX;
      let dy = event.clientY - originY;
      const length = Math.hypot(dx, dy);
      if (length > TRAVEL) {
        dx = (dx / length) * TRAVEL;
        dy = (dy / length) * TRAVEL;
      }
      place(dx, dy);
      // Screen y grows downwards; forward is up.
      playerInput.setStick(dx / TRAVEL, -dy / TRAVEL);
    };
    const onDown = (event: PointerEvent) => {
      if (pointer !== null) return;
      pointer = event.pointerId;
      const box = element.getBoundingClientRect();
      originX = box.left + box.width / 2;
      originY = box.top + box.height / 2;
      capture(element, event.pointerId);
      element.dataset.active = "true";
      move(event);
      event.preventDefault();
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId === pointer) move(event);
    };
    const onEnd = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      pointer = null;
      delete element.dataset.active;
      place(0, 0);
      playerInput.setStick(0, 0);
    };

    element.addEventListener("pointerdown", onDown);
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onEnd);
    element.addEventListener("pointercancel", onEnd);
    return () => {
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onEnd);
      element.removeEventListener("pointercancel", onEnd);
      playerInput.setStick(0, 0);
    };
  }, []);

  return (
    <div
      ref={base}
      className="pointer-events-auto absolute bottom-8 left-6 z-20 flex h-32 w-32 touch-none select-none items-center justify-center rounded-full border border-line-strong bg-ink/35 data-[active=true]:border-signal"
      role="application"
      aria-label={label}
      data-testid="touch-stick"
    >
      <div ref={knob} className="h-12 w-12 rounded-full border border-paper/45 bg-paper/15 will-change-transform" />
    </div>
  );
}
