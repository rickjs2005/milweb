export interface AutomaticDoorConfig {
  /** Someone closer than this opens the door. */
  readonly openRadius: number;
  /** The door only closes again once everyone is farther than this (hysteresis). */
  readonly closeRadius: number;
  /** Seconds the leaves take to travel fully. */
  readonly travelTime: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Sensor logic of a sliding door, free of any rendering. `openness` runs 0..1 at constant
 * speed, so a visitor who turns back mid-way reverses the leaves from where they are.
 */
export class AutomaticDoor {
  private target: 0 | 1 = 0;
  private progress = 0;

  constructor(private readonly config: AutomaticDoorConfig) {
    if (config.closeRadius < config.openRadius) {
      throw new Error("AutomaticDoor: closeRadius must not be smaller than openRadius.");
    }
  }

  /** True while the sensor wants the door open (not necessarily fully open yet). */
  get wantsOpen(): boolean {
    return this.target === 1;
  }

  /** Eased leaf travel, 0 closed to 1 open. */
  get openness(): number {
    return smooth(this.progress);
  }

  /**
   * Forgets whoever it opened for. Hysteresis keeps an open door open for somebody who is
   * merely standing near it; after this it closes, and opens again only for someone who
   * comes within opening range.
   */
  release(): void {
    this.target = 0;
  }

  /**
   * @param distance horizontal distance to the nearest presence, or null when nobody is there
   * @param dt seconds since the last update
   * @returns true when the sensor state flipped on this update
   */
  update(distance: number | null, dt: number): boolean {
    const previous = this.target;
    if (distance !== null && distance < this.config.openRadius) this.target = 1;
    else if (distance === null || distance > this.config.closeRadius) this.target = 0;

    const step = Math.max(0, dt) / this.config.travelTime;
    this.progress = Math.min(1, Math.max(0, this.progress + (this.target === 1 ? step : -step)));
    return previous !== this.target;
  }
}
