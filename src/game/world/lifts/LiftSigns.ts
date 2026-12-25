import { Group, type CanvasTexture, type Mesh, type MeshBasicMaterial, type PlaneGeometry } from "three";
import { HQ } from "@/game/world/layout";
import { CABINS, floorLevel, levelNumber, type PlaceId } from "@/game/world/places";
import { fit, heading, INK, label, paintedTexture, repaint, track, wallText, type Fonts } from "@/game/world/text";

/** A stop as the lift names it: its mark on the panel ("T", "03") and its name. */
export interface LiftStop {
  readonly mark: string;
  readonly name: string;
}

/** The strip over a doorway: which stop this is, among all of them. */
const STRIP = { width: 1.8, height: 0.27, above: 0.52, pixelsPerMetre: 500 };
/** The list on the cabin's back wall: every stop, by number and name. */
const DIRECTORY = { width: 2.16, height: 2.34, centre: 1.5, pixelsPerMetre: 420 };
const OFF_THE_WALL = 0.012;

type Sign = Mesh<PlaneGeometry, MeshBasicMaterial>;

/**
 * What the lifts say about themselves, painted at run time in the visitor's language: over each
 * doorway the row of stops with this one lit, and on the back wall of each cabin — the wall the
 * camera looks at as the visitor walks in — the directory of the building. Like the doors, there
 * is one set for the whole building: it stands at the stop the visitor is at and is repainted
 * for it.
 *
 * With a floor already decided on in the lobby there is nothing to choose in the cabin: its wall has that floor's
 * number and name, and no list (24 Dec 2026).
 */
export class LiftSigns {
  readonly root = new Group();
  private readonly signs: Sign[] = [];
  private readonly strip: CanvasTexture;
  private readonly directory: CanvasTexture;
  private here = 0;
  private bound: number | null = null;

  /** @param stops every stop, the lobby first (the order of the lift's own numbers) */
  constructor(
    private readonly stops: readonly LiftStop[],
    private readonly fonts: Fonts,
  ) {
    const { lifts } = HQ;
    this.root.name = "LiftSigns";
    const px = (metres: number, density: number) => Math.round(metres * density);
    this.strip = paintedTexture(px(STRIP.width, STRIP.pixelsPerMetre), px(STRIP.height, STRIP.pixelsPerMetre), () => {});
    this.directory = paintedTexture(
      px(DIRECTORY.width, DIRECTORY.pixelsPerMetre),
      px(DIRECTORY.height, DIRECTORY.pixelsPerMetre),
      () => {},
    );

    // Both kinds of sign are read by somebody looking towards +x: they face -x.
    const place = (sign: Sign, x: number, y: number, z: number) => {
      sign.position.set(x, y, z);
      sign.rotation.y = -Math.PI / 2;
      this.root.add(sign);
      this.signs.push(sign);
    };
    for (let cabin = 0; cabin < CABINS; cabin += 1) {
      const z = lifts.centersZ[cabin]!;
      // On the band of stone, over the line of light above the doorway.
      place(wallText(this.strip, STRIP.width, STRIP.height), lifts.wallX - 0.09 - OFF_THE_WALL, lifts.doorHeight + STRIP.above, z);
      place(
        wallText(this.directory, DIRECTORY.width, DIRECTORY.height),
        lifts.wallX + lifts.wall + lifts.cabinDepth - OFF_THE_WALL,
        DIRECTORY.centre,
        z,
      );
    }
    this.moveTo("ground");
  }

  /** Stands the signs at a stop and lights that stop on them. */
  moveTo(place: PlaceId): void {
    const here = levelNumber(place);
    this.here = here;
    this.bound = null;
    this.root.position.y = floorLevel(place);
    repaint(this.strip, (ctx, width, height) => this.paintStrip(ctx, width, height, here));
    this.writeWall();
  }

  /** The floor the cabins are going to, when the visitor has decided on one: its number, and not the list. Null for the list. */
  bind(place: PlaceId | null): void {
    const bound = place === null ? null : levelNumber(place);
    if (bound === this.bound) return;
    this.bound = bound;
    this.writeWall();
  }

  private writeWall(): void {
    const { bound, here } = this;
    repaint(this.directory, (ctx, width, height) => (bound === null ? this.paintDirectory(ctx, width, height, here) : this.paintBound(ctx, width, height, bound)));
  }

  private paintBound(ctx: CanvasRenderingContext2D, width: number, height: number, bound: number): void {
    const stop = this.stops[bound];
    if (!stop) return;
    ctx.textAlign = "center";
    ctx.fillStyle = INK.paper;
    ctx.font = heading(Math.round(height * 0.3), this.fonts);
    track(ctx, 0);
    ctx.fillText(stop.mark, width / 2, height * 0.56);
    ctx.fillStyle = INK.signal;
    ctx.fillRect(width * 0.44, height * 0.63, width * 0.12, 6);
    ctx.fillStyle = INK.ash;
    fit(ctx, stop.name, width * 0.9, Math.round(height * 0.088), 24, (size) => heading(size, this.fonts));
    ctx.fillText(stop.name, width / 2, height * 0.76);
  }

  private paintStrip(ctx: CanvasRenderingContext2D, width: number, height: number, here: number): void {
    const { stops, fonts } = this;
    ctx.font = label(Math.round(height * 0.44), fonts);
    track(ctx, 4);
    ctx.textAlign = "center";
    const step = width / stops.length;
    stops.forEach((stop, index) => {
      ctx.fillStyle = index === here ? INK.signal : INK.smoke;
      ctx.fillText(stop.mark, step * (index + 0.5), height * 0.66);
    });
  }

  private paintDirectory(ctx: CanvasRenderingContext2D, width: number, height: number, here: number): void {
    const { stops, fonts } = this;
    const row = height / stops.length;
    // The top floor first, as the buttons of a cabin are.
    [...stops].reverse().forEach((stop, line) => {
      const index = stops.length - 1 - line;
      const current = index === here;
      const baseline = row * (line + 0.64);
      if (line > 0) {
        ctx.fillStyle = "rgb(236 231 222 / 0.16)";
        ctx.fillRect(0, row * line, width, 2);
      }
      ctx.fillStyle = current ? INK.signal : INK.smoke;
      ctx.font = label(Math.round(row * 0.3), fonts);
      track(ctx, 4);
      ctx.fillText(stop.mark, 0, baseline);
      ctx.fillStyle = current ? INK.paper : INK.ash;
      track(ctx, -1.5);
      // Every name at the size the longest one fits: a list reads as one thing.
      ctx.font = heading(this.nameSize(ctx, width * 0.76, Math.round(row * 0.42)), fonts);
      ctx.fillText(stop.name, width * 0.22, baseline);
    });
  }

  private size: number | null = null;
  private nameSize(ctx: CanvasRenderingContext2D, maxWidth: number, max: number): number {
    if (this.size !== null) return this.size;
    let size = max;
    for (; size > 24; size -= 2) {
      ctx.font = heading(size, this.fonts);
      if (this.stops.every((stop) => ctx.measureText(stop.name).width <= maxWidth)) break;
    }
    this.size = size;
    return size;
  }

  /** Frees the GPU side. The host removes `root` from the scene. */
  dispose(): void {
    for (const sign of this.signs) {
      sign.material.dispose();
      sign.geometry.dispose();
    }
    this.signs.length = 0;
    this.strip.dispose();
    this.directory.dispose();
  }
}
