import type { FloorId } from "@/game/world/places";
import { BEHIND, clearOf, TRAYS } from "./plan";

/**
 * How the miniature moves (24 Dec 2026), without a scene: how far down its front is, how far out each tray, how lit each
 * edge and each key. Nothing here is a clip that runs: everything is on its way to what is asked for now, from where it
 * is. So a change of mind is taken up at once, at any moment, and there is nothing under way that could come back late.
 */

/** What is asked of the miniature, frame by frame. */
export interface CutawayState {
  readonly open: boolean;
  /** The floor looked at in the directory, on a tray or on a key; and the one decided on. */
  readonly preview: FloorId | null;
  readonly destination: FloorId | null;
  /** Somebody is near enough to use it. */
  readonly near: boolean;
  /** Less movement was asked for: everything is where it goes, at once. */
  readonly calm: boolean;
}

/**
 * A value on its way to another as a thing with some weight goes: it sets off and arrives without a jolt, does not go
 * past, and asked for something else half way it goes on from where it is, and as fast as it was going. `seconds` is how
 * long it takes from rest to rest (99 parts in a hundred of the way). Worked out exactly, and not step by step: the same
 * at 30 frames a second as at 120.
 */
export class Eased {
  value = 0;
  private speed = 0;
  private readonly rate: number;

  constructor(seconds: number) {
    this.rate = 6.64 / seconds;
  }

  step(delta: number, to: number): void {
    const { rate } = this;
    const off = this.value - to;
    const pull = this.speed + rate * off;
    const left = Math.exp(-rate * delta);
    this.value = to + (off + pull * delta) * left;
    this.speed = (this.speed - rate * pull * delta) * left;
    // Near enough that nobody could tell, it is there: whatever is still can be left alone.
    if (Math.abs(this.value - to) < 1e-3 && Math.abs(this.speed) < 0.02) this.set(to);
  }

  /** There at once, and still. */
  set(value: number): void {
    this.value = value;
    this.speed = 0;
  }

  /** Whether it is where it was going, and has stopped. */
  at(to: number): boolean {
    return this.value === to && this.speed === 0;
  }
}

/** How long each thing takes (seconds). */
export const TIMING = { front: 0.6, tray: 0.28, light: 0.3, key: 0.16, near: 0.7 } as const;

/** A frame longer than this is taken in pieces, so that the trays and the front mind one another however slow the device is; and past `most` everything has arrived. */
const PIECE = 1 / 60;
const MOST = 2;

export class Mechanism {
  /** How far down the front is: 0 closed, 1 out of sight. */
  readonly front = new Eased(TIMING.front);
  /** Of each tray, from the first: how far out it is, how much its edge is looked at, and how much it is decided on. */
  readonly out = TRAYS.map(() => new Eased(TIMING.tray));
  readonly looked = TRAYS.map(() => new Eased(TIMING.light));
  readonly chosen = TRAYS.map(() => new Eased(TIMING.light));
  /** Of each key: how far in it is. */
  readonly pressed = TRAYS.map(() => new Eased(TIMING.key));
  /** How much the keys are lit for somebody who has come near. */
  readonly near = new Eased(TIMING.near);
  /** Whether nothing is on its way. */
  still = true;

  /** One frame. */
  step(delta: number, asked: CutawayState): void {
    if (asked.calm) {
      this.place(asked);
      return;
    }
    for (let left = Math.min(delta, MOST); left > 1e-6; left -= PIECE) this.piece(Math.min(left, PIECE), asked);
    this.still = this.arrived(asked);
  }

  /** The tray that comes forward: the one looked at or, with none, the one decided on; none while it is closed. */
  private ahead({ open, preview, destination }: CutawayState): FloorId | null {
    return open ? (preview ?? destination) : null;
  }

  /** Whoever has it open is at it. */
  private by({ open, near }: CutawayState): number {
    return open || near ? 1 : 0;
  }

  private piece(delta: number, asked: CutawayState): void {
    const { front, out } = this;
    front.step(delta, asked.open ? 1 : 0);
    // On its way up it waits under a tray that is still in its way ...
    TRAYS.forEach((tray, i) => {
      if (out[i]!.value > BEHIND && front.value < clearOf(tray)) front.set(clearOf(tray));
    });
    // ... and on its way down no tray sets out through it. All go at one pace: as one comes, whichever was out goes, and never two are more than half out.
    const ahead = this.ahead(asked);
    TRAYS.forEach((tray, i) => {
      out[i]!.step(delta, tray.floor === ahead && front.value >= clearOf(tray) ? 1 : 0);
      this.looked[i]!.step(delta, tray.floor === asked.preview ? 1 : 0);
      this.chosen[i]!.step(delta, tray.floor === asked.destination ? 1 : 0);
      this.pressed[i]!.step(delta, tray.floor === asked.preview ? 1 : 0);
    });
    this.near.step(delta, this.by(asked));
  }

  /** Everything where it goes, at once. */
  private place(asked: CutawayState): void {
    const ahead = this.ahead(asked);
    this.front.set(asked.open ? 1 : 0);
    TRAYS.forEach(({ floor }, i) => {
      this.out[i]!.set(floor === ahead ? 1 : 0);
      this.looked[i]!.set(floor === asked.preview ? 1 : 0);
      this.chosen[i]!.set(floor === asked.destination ? 1 : 0);
      this.pressed[i]!.set(floor === asked.preview ? 1 : 0);
    });
    this.near.set(this.by(asked));
    this.still = true;
  }

  private arrived(asked: CutawayState): boolean {
    const ahead = this.ahead(asked);
    return (
      this.front.at(asked.open ? 1 : 0) &&
      this.near.at(this.by(asked)) &&
      TRAYS.every(({ floor }, i) => {
        const [looked, chosen] = [floor === asked.preview ? 1 : 0, floor === asked.destination ? 1 : 0];
        return this.out[i]!.at(floor === ahead ? 1 : 0) && this.looked[i]!.at(looked) && this.chosen[i]!.at(chosen) && this.pressed[i]!.at(looked);
      })
    );
  }

  /** The tray that is furthest out, by its place among them, or -1 with all of them put away. */
  get foremost(): number {
    let most = -1;
    this.out.forEach(({ value }, i) => {
      if (value > 0.005 && (most < 0 || value > this.out[most]!.value)) most = i;
    });
    return most;
  }
}
