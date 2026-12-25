"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

interface CornerMenuProps {
  /** Text of the button that opens the panel. */
  label: string;
  testId: string;
  /** Told when the panel opens and closes: the scene has things that wait for it. */
  onToggle?: (open: boolean) => void;
  /** The panel's content; as a function, it is given the way to close the panel. */
  children: ReactNode | ((close: () => void) => ReactNode);
}

/** A corner button with a panel under it. Closes on Escape and on a click anywhere else. */
export function CornerMenu({ label, testId, onToggle, children }: CornerMenuProps) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const panelId = useId();
  /** Where the keyboard was in the dialog this was opened over, if it was over one: it goes back there. */
  const before = useRef<HTMLElement | null>(null);

  useEffect(() => {
    onToggle?.(open);
    return () => onToggle?.(false);
  }, [open, onToggle]);

  useEffect(() => {
    if (open || !before.current) return;
    if (before.current.isConnected) before.current.focus({ preventScroll: true });
    before.current = null;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        className="hq-label hq-link inline-flex min-h-11 items-center"
        aria-expanded={open}
        aria-controls={panelId}
        onPointerDown={() => {
          const at = document.activeElement;
          if (!open) before.current = at instanceof HTMLElement && at.closest('[role="dialog"]') ? at : null;
        }}
        onClick={() => setOpen((value) => !value)}
        data-testid={`${testId}-toggle`}
      >
        {label}
      </button>

      {open && (
        <div
          id={panelId}
          className="absolute right-0 top-full z-10 mt-3 max-h-[70dvh] w-72 overflow-y-auto border border-line bg-coal/95 p-5 backdrop-blur-sm"
          style={{ textShadow: "none" }}
          data-testid={`${testId}-panel`}
        >
          {typeof children === "function" ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
}
