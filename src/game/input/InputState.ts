/**
 * What the visitor is asking for, whatever device they hold. Keyboard, mouse and touch all
 * write here; the player and the camera read from here and never see an event.
 *
 * Movement is a state (held keys, a tilted stick). Looking, zooming and interacting are
 * one-shot: each is handed out once by its take*() and then cleared.
 */
export interface MoveIntent {
  /** Right is positive. Together with `y` the vector's length is at most 1. */
  readonly x: number;
  /** Forward (away from the camera) is positive. */
  readonly y: number;
  readonly run: boolean;
}

const ACTIONS = {
  forward: ["KeyW", "ArrowUp"],
  back: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  run: ["ShiftLeft", "ShiftRight"],
  interact: ["KeyE"],
  // Composes the picture on what the floor has to show (the Lab's intelligence): see camera/compose.ts.
  reframe: ["KeyC"],
} as const;

type Action = keyof typeof ACTIONS;

const ACTION_BY_CODE = new Map<string, Action>(
  (Object.entries(ACTIONS) as [Action, readonly string[]][]).flatMap(([action, codes]) =>
    codes.map((code) => [code, action] as const),
  ),
);

/** A stick pushed beyond this fraction of its travel means "run". */
export const STICK_RUN_THRESHOLD = 0.82;
const STICK_DEAD_ZONE = 0.12;

/** `KeyboardEvent.code` values the game uses: these must not scroll the page or type. */
export const isGameKey = (code: string): boolean => ACTION_BY_CODE.has(code);

/** True for the key that uses what is within reach. */
export const isInteractKey = (code: string): boolean => ACTION_BY_CODE.get(code) === "interact";

export class InputState {
  private readonly held = new Set<string>();
  private readonly stick = { x: 0, y: 0 };
  private readonly look = { x: 0, y: 0 };
  private zoom = 0;
  private interact = false;
  private reframe = false;

  /** @returns true when the key belongs to the game (the caller may prevent its default). */
  keyDown(code: string, repeat = false): boolean {
    const action = ACTION_BY_CODE.get(code);
    if (!action) return false;
    if (action === "interact" && !repeat && !this.held.has(code)) this.interact = true;
    if (action === "reframe" && !repeat && !this.held.has(code)) this.reframe = true;
    this.held.add(code);
    return true;
  }

  keyUp(code: string): boolean {
    this.held.delete(code);
    return ACTION_BY_CODE.has(code);
  }

  /** Forget every held key and the stick: the window lost focus, or play was suspended. */
  releaseAll(): void {
    this.held.clear();
    this.stick.x = 0;
    this.stick.y = 0;
    this.look.x = 0;
    this.look.y = 0;
    this.zoom = 0;
    this.interact = false;
    this.reframe = false;
  }

  /** Virtual stick position: x right, y forward, each in -1..1. */
  setStick(x: number, y: number): void {
    this.stick.x = x;
    this.stick.y = y;
  }

  /** Pointer travel in CSS pixels since the last frame. */
  addLook(dx: number, dy: number): void {
    this.look.x += dx;
    this.look.y += dy;
  }

  /** Positive pulls the camera away. */
  addZoom(amount: number): void {
    this.zoom += amount;
  }

  pressInteract(): void {
    this.interact = true;
  }

  /** The touch screen's button for what C does: the Lab's picture composed on its core again. */
  pressReframe(): void {
    this.reframe = true;
  }

  movement(): MoveIntent {
    const down = (action: Action) => ACTIONS[action].some((code) => this.held.has(code));
    let x = (down("right") ? 1 : 0) - (down("left") ? 1 : 0);
    let y = (down("forward") ? 1 : 0) - (down("back") ? 1 : 0);
    let run = down("run");

    if (x === 0 && y === 0) {
      const tilt = Math.hypot(this.stick.x, this.stick.y);
      if (tilt > STICK_DEAD_ZONE) {
        // Re-map the live range so the stick eases out of the dead zone instead of jumping.
        const live = Math.min(1, (tilt - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE));
        x = (this.stick.x / tilt) * live;
        y = (this.stick.y / tilt) * live;
        run = run || tilt >= STICK_RUN_THRESHOLD;
      }
    }

    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    return { x, y, run };
  }

  takeLook(): { x: number; y: number } {
    const delta = { x: this.look.x, y: this.look.y };
    this.look.x = 0;
    this.look.y = 0;
    return delta;
  }

  takeZoom(): number {
    const amount = this.zoom;
    this.zoom = 0;
    return amount;
  }

  takeInteract(): boolean {
    const pressed = this.interact;
    this.interact = false;
    return pressed;
  }

  takeReframe(): boolean {
    const pressed = this.reframe;
    this.reframe = false;
    return pressed;
  }
}

/** The one input state of the running game. */
export const playerInput = new InputState();
