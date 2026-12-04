import type { Mesh, MeshBasicMaterial, PlaneGeometry, Texture } from "three";

/**
 * How a screen goes through the other screens of its piece for somebody who stands at it, in
 * seconds: nothing is fetched before they have stood there `dwell`; the first change comes
 * `first` after they arrived, the next every `hold`; each change is a dip to `dim` of the
 * screen's level and back, `fade` each way.
 */
export const SHOW = { dwell: 0.9, first: 2.6, hold: 4.4, fade: 0.3, dim: 0.16 } as const;

/** Fetches a picture for a screen. */
export type PictureLoader = (url: string) => Promise<Texture>;

type ScreenMesh = Mesh<PlaneGeometry, MeshBasicMaterial>;

interface Screen {
  readonly mesh: ScreenMesh;
  /** The picture the wall shows: the piece's first. It is the wall's, and is never let go here. */
  readonly own: Texture;
  /** Where the piece's other screens are. */
  readonly more: readonly string[];
  /** How bright the screen is at rest. */
  readonly level: number;
  /** How much of that it shows now: 1 at rest, less in the dip of a change. */
  gain: number;
}

/** A change of picture under way: down to the dip, the swap, and up again. */
interface Turn {
  readonly screen: Screen;
  readonly to: Texture;
  readonly from: number;
  elapsed: number;
  swapped: boolean;
  /** What to do once the old picture is off the screen (let it go). */
  readonly after: (() => void) | null;
}

/**
 * The screens of a gallery, for whoever stops at one: the screen then goes through the other
 * screens of its piece — the light site's own — and goes back to the first when they walk on.
 *
 * Only the screen somebody stands at ever holds more than its first picture, and it fetches the
 * others when they have stopped there, one after another: a room of seventeen screens costs the
 * GPU seventeen pictures and three, never sixty-eight. A visitor who asked for less motion gets
 * walls that stay as they are.
 */
export class ScreenShow {
  private readonly screens = new Map<string, Screen>();
  private readonly turns: Turn[] = [];
  /** The screen somebody stands at, for how long, and how long its present picture has been up. */
  private at: string | null = null;
  private stood = 0;
  private held = 0;
  /** Which picture is on it: 0 its own, then the others in order. */
  private frame = 0;
  /** The others as they arrive: undefined is on its way, null did not come. */
  private pictures: (Texture | null | undefined)[] = [];
  private asked = false;
  /** Whether the picture has changed at all since they stopped here. */
  private turned = false;
  /** Changes whenever the screen stood at changes: a picture that arrives late is for nobody. */
  private epoch = 0;

  constructor(
    private readonly load: PictureLoader,
    private readonly still = false,
  ) {}

  /** A screen that has more to show than its own picture. One without a picture, or with nothing more, is left alone. */
  add(slug: string, mesh: ScreenMesh, own: Texture | null, more: readonly string[], level: number): void {
    if (!own || more.length === 0) return;
    this.screens.set(slug, { mesh, own, more, level, gain: 1 });
  }

  /** The screen somebody stands at, and which of its pictures is up (0 is its own): tests and tools read it. */
  get showing(): { slug: string | null; frame: number } {
    return { slug: this.at, frame: this.frame };
  }

  /**
   * One frame. `slug` is the piece whose screen the visitor stands at, or null. `chosen` is the
   * picture somebody has picked for it (0 its own, then the others), or null while nobody has:
   * the screen then goes through them by itself.
   */
  update(delta: number, slug: string | null, chosen: number | null = null): void {
    const wanted = !this.still && slug !== null && this.screens.has(slug) ? slug : null;
    if (wanted !== this.at) {
      this.leave();
      this.at = wanted;
    }
    this.advance(delta, chosen);
    this.run(delta);
  }

  /** The visitor has walked on: the screen goes back to its own picture, and the others are let go. */
  private leave(): void {
    const screen = this.at ? this.screens.get(this.at) : undefined;
    this.epoch += 1;
    const mine = this.pictures;
    this.pictures = [];
    this.stood = 0;
    this.held = 0;
    this.frame = 0;
    this.asked = false;
    this.turned = false;
    const release = () => {
      for (const picture of mine) picture?.dispose();
    };
    if (!screen) return release();
    // Whatever change was under way on it is dropped; what counts is what is on it now.
    for (let index = this.turns.length - 1; index >= 0; index -= 1) {
      if (this.turns[index]!.screen === screen) this.turns.splice(index, 1);
    }
    if (screen.mesh.material.map === screen.own && screen.gain === 1) release();
    // Back to its own picture by the same dip, from however bright it is at this moment; the
    // others are let go once they are off the screen.
    else this.turns.push({ screen, to: screen.own, from: screen.gain, elapsed: 0, swapped: false, after: release });
  }

  /** Counts the time stood at a screen: asks for its other pictures, and changes to the next one in its turn. */
  private advance(delta: number, chosen: number | null): void {
    const screen = this.at ? this.screens.get(this.at) : undefined;
    if (!screen) return;
    this.stood += delta;
    this.held += delta;
    // Somebody choosing does not wait to have stood there: the others are asked for at once.
    if (!this.asked && (this.stood >= SHOW.dwell || chosen !== null)) {
      this.asked = true;
      this.pictures = screen.more.map(() => undefined);
      void this.fetch(screen, this.epoch);
    }
    const busy = this.turns.some((turn) => turn.screen === screen);
    if (chosen !== null) {
      // The screen shows what was picked, as soon as it has come; and stays on it.
      const next = Math.min(Math.max(0, Math.round(chosen)), screen.more.length);
      if (next === this.frame || busy) return;
      const picture = next === 0 ? screen.own : this.pictures[next - 1];
      if (!picture) return;
      this.turns.push({ screen, to: picture, from: screen.gain, elapsed: 0, swapped: false, after: null });
      this.frame = next;
      this.held = 0;
      this.turned = true;
      return;
    }
    const due = this.turned ? SHOW.hold : SHOW.first;
    if (!this.asked || this.held < due || busy) return;

    // The next picture that came: one that did not is passed over, one on its way is waited for.
    const count = screen.more.length + 1;
    for (let step = 1; step <= count; step += 1) {
      const next = (this.frame + step) % count;
      if (next === this.frame) return;
      const picture = next === 0 ? screen.own : this.pictures[next - 1];
      if (picture === undefined) return;
      if (picture === null) continue;
      this.turns.push({ screen, to: picture, from: screen.gain, elapsed: 0, swapped: false, after: null });
      this.frame = next;
      this.held = 0;
      this.turned = true;
      return;
    }
  }

  /** The changes under way: each dips, swaps its picture at the bottom of the dip, and comes back up. */
  private run(delta: number): void {
    for (let index = this.turns.length - 1; index >= 0; index -= 1) {
      const turn = this.turns[index]!;
      const { screen } = turn;
      turn.elapsed += delta;
      if (!turn.swapped && turn.elapsed >= SHOW.fade) {
        screen.mesh.material.map = turn.to;
        turn.swapped = true;
        turn.after?.();
      }
      if (turn.elapsed >= 2 * SHOW.fade) {
        screen.gain = 1;
        this.turns.splice(index, 1);
      } else if (turn.swapped) {
        screen.gain = SHOW.dim + (1 - SHOW.dim) * ((turn.elapsed - SHOW.fade) / SHOW.fade);
      } else {
        screen.gain = turn.from + (SHOW.dim - turn.from) * (turn.elapsed / SHOW.fade);
      }
      this.light(screen);
    }
  }

  private light(screen: Screen): void {
    screen.mesh.material.color.setScalar(screen.level * screen.gain);
  }

  /** Fetches a screen's other pictures, one after another. What arrives for a screen already left is let go. */
  private async fetch(screen: Screen, epoch: number): Promise<void> {
    for (let index = 0; index < screen.more.length; index += 1) {
      let picture: Texture | null = null;
      try {
        picture = await this.load(screen.more[index]!);
      } catch {
        picture = null;
      }
      if (epoch !== this.epoch) {
        picture?.dispose();
        return;
      }
      this.pictures[index] = picture;
    }
  }

  /** Puts every screen back on its own picture and lets the others go. The screens themselves are the floor's. */
  dispose(): void {
    this.epoch += 1;
    this.turns.length = 0;
    for (const screen of this.screens.values()) {
      screen.mesh.material.map = screen.own;
      screen.gain = 1;
      this.light(screen);
    }
    for (const picture of this.pictures) picture?.dispose();
    this.pictures = [];
    this.at = null;
    this.frame = 0;
    this.screens.clear();
  }
}
