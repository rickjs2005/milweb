import gsap from "gsap";

/**
 * The black layer that covers the picture while something on stage changes abruptly: a cut
 * between shots, a character being placed, the camera changing hands. The interface owns the
 * element; everything else only asks for a dip.
 */
let element: HTMLElement | null = null;
const state = { opacity: 0 };
let running: gsap.core.Timeline | null = null;

const apply = () => {
  if (element) element.style.opacity = String(state.opacity);
};

export const curtain = {
  attach(target: HTMLElement | null): void {
    element = target;
    apply();
  },

  /**
   * Fades to black, runs `onBlack` while nothing can be seen, and fades back in.
   * A dip that is interrupted by another continues from wherever the first one got to.
   */
  dip(onBlack: () => void, seconds = 0.6): gsap.core.Timeline {
    running?.kill();
    running = gsap
      .timeline()
      .to(state, { opacity: 1, duration: seconds, ease: "power2.in", onUpdate: apply })
      .add(onBlack)
      .to(state, { opacity: 0, duration: seconds * 1.25, ease: "power2.out", onUpdate: apply });
    return running;
  },

  /** Fades to black and stays there. Resolves when nothing can be seen. */
  close(seconds = 0.6): Promise<void> {
    running?.kill();
    return new Promise((resolve) => {
      running = gsap
        .timeline({ onComplete: resolve })
        .to(state, { opacity: 1, duration: seconds, ease: "power2.in", onUpdate: apply });
    });
  },

  /** Fades back in from wherever the curtain is. Resolves when the picture is clear. */
  open(seconds = 0.75): Promise<void> {
    running?.kill();
    return new Promise((resolve) => {
      running = gsap
        .timeline({ onComplete: resolve })
        .to(state, { opacity: 0, duration: seconds, ease: "power2.out", onUpdate: apply });
    });
  },

  /** Drops the curtain's state at once (the scene is being torn down). */
  clear(): void {
    running?.kill();
    running = null;
    state.opacity = 0;
    apply();
  },
};

/** Dip length for a visitor who asked for less motion: the cut stays, the fade nearly goes. */
export const dipSeconds = (reducedMotion: boolean, seconds = 0.6): number => (reducedMotion ? 0.12 : seconds);
