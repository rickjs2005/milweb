import { Group, type BufferGeometry, type MeshBasicMaterial, type Mesh } from "three";
import type { Place } from "@/data/duet";
import { box, glow, solid } from "./props/kit";

/**
 * A place on a picture, pointed at: four thin bars of light round it. Always over the picture, a finger's breadth
 * proud of it, and never drawn on it: the picture stays the work's own.
 */
export class Outline {
  readonly root = new Group();
  private readonly bars: readonly Mesh[];

  constructor(name: string) {
    this.root.name = name;
    this.root.visible = false;
    const light = glow("#ff4f00", 1.7);
    this.bars = [0, 1, 2, 3].map(() => solid(light, box(1, 1, 0.004)));
    this.root.add(...this.bars);
  }

  /** Round `place` of a picture `width` by `height` whose middle is this outline's own; null puts it out. */
  round(place: Place | null, width: number, height: number, thick = 0.016): void {
    this.root.visible = place !== null;
    if (!place) return;
    const [x0, x1] = [(place.x0 - 0.5) * width, (place.x1 - 0.5) * width];
    const [y0, y1] = [(0.5 - place.y1) * height, (0.5 - place.y0) * height];
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const at = [[cx, y1, x1 - x0 + thick, thick], [cx, y0, x1 - x0 + thick, thick], [x0, cy, thick, y1 - y0], [x1, cy, thick, y1 - y0]] as const;
    this.bars.forEach((bar, index) => {
      const [x, y, w, h] = at[index]!;
      bar.position.set(x, y, 0);
      bar.scale.set(w, h, 1);
    });
  }

  dispose(): void {
    for (const bar of this.bars) (bar.geometry as BufferGeometry).dispose();
    (this.bars[0]!.material as MeshBasicMaterial).dispose();
    this.root.clear();
  }
}

/** A place of a picture, as the big panel shows that picture: filled from its top, `page` of its width being the page's own. */
export function onPanel(place: Place, shape: number, panel: number, page = 1): Place | null {
  const tall = Math.min(1, (shape * page) / panel);
  const wide = Math.min(1, panel / (shape * page));
  const across = (x: number) => (x / page - 0.5) / wide + 0.5;
  const made = { x0: Math.max(0.003, across(place.x0)), x1: Math.min(0.997, across(place.x1)), y0: place.y0 / tall, y1: Math.min(0.996, place.y1 / tall) };
  return made.x1 > made.x0 && made.y1 > made.y0 ? made : null;
}
