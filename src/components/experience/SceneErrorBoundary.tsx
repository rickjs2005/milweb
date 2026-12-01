"use client";

import { Component, type ReactNode } from "react";
import { useExperience } from "@/store/experience";

interface Props {
  children: ReactNode;
}

interface State {
  failed: boolean;
}

/**
 * Anything thrown while creating the renderer or rendering the scene ends up here and is
 * turned into the visible, recoverable error state — never a blank canvas.
 */
export class SceneErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error("[hq] scene failed:", error);
    // A code, not a sentence: the error screen says it in the visitor's language.
    useExperience.getState().fail({ kind: "renderer", code: "crash", detail });
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
