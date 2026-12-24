import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, type CanvasTexture, type Texture } from "three";
import { DUET, pictureOf, sideAt, type DuetDevice, type Side } from "@/data/duet";
import { worksOf } from "@/data/portfolio";
import { disposeWallText, fit, heading, INK, label, paintedTexture, track, wallText, body, type Fonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";
import { Outline } from "./outline";
import { box, clamp01, disc, ease, glow, letGo, many, noise, solid, stuff } from "./props/kit";

/**
 * Two pages of the same company at the same height, behind Caio's bench (23 Dec 2026, Rick's brief "Projetos 03",
 * scene 10): the one that sells the drone, the one that says who the company is. A small model of each at its end of
 * the bench, and between them a piece of brass on a rail: the page it is nearer to is the one that is lit, with the
 * first thing that page lets one do pointed at. It draws what the store says (store/show.ts, `duet`).
 */
export interface DuetAsk {
  readonly open: boolean;
  readonly at: number;
  readonly device: DuetDevice;
  /** A phone held upright: one page at a time. */
  readonly upright: boolean;
}
export interface DuetWords {
  /** Over what a page's first action is: "Primeira ação". */
  readonly first: string;
}

/** The two screens, over the back of the bench (metres; y over its top): how wide each is, how far apart, how high. */
export const SCREENS = { width: 2.0, height: 1.25, gap: 0.08, middle: 1.0, back: -0.3 } as const;
/** The rail the brass piece goes along, from the product's end to the company's. */
export const RAIL = { half: 0.36, y: 0.045, z: 0.66 } as const;
const PHONE = 480 / 1040;

/** The machine, small: a body, four arms, their motors, its feet. Nobody's part list: a sign of a drone. */
function machine(): Group {
  const root = new Group();
  const [white, dark] = [stuff("#cfcac0", 0.45), stuff("#1b1c1e", 0.55, 0.3)];
  const arms = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  root.add(
    solid(white, new SphereGeometry(0.07, 22, 16).scale(1.15, 0.8, 1).translate(0, 0.17, 0), box(0.09, 0.05, 0.11, 0, 0.215, 0), new CylinderGeometry(0.052, 0.062, 0.07, 20).translate(0, 0.115, 0)),
    solid(dark, ...arms.flatMap(([x, z]) => [box(0.2, 0.014, 0.014, x * 0.115, 0.205, z * 0.075, 0, -x * z * 0.58, 0), new CylinderGeometry(0.017, 0.02, 0.045, 14).translate(x * 0.2, 0.22, z * 0.135), box(0.01, 0.13, 0.01, x * 0.07, 0.075, z * 0.06, z * 0.16, 0, x * 0.22)]), box(0.012, 0.01, 0.2, 0.086, 0.012, 0), box(0.012, 0.01, 0.2, -0.086, 0.012, 0)),
    solid(glow("#ff4f00", 1.2), ...arms.map(([x, z]) => disc(0.007, 0.006, x * 0.2, 0.198, z * 0.154, 12))),
    many(new BoxGeometry(0.17, 0.004, 0.014), stuff("#2a2b2d", 0.6), arms.map(([x, z], index) => ({ x: x * 0.2, y: 0.246, z: z * 0.135, turn: index * 0.7 + 0.3 }))),
  );
  root.name = "Duet:machine";
  return root;
}

/** The land, small: a rise, rows of coffee, a house, a silo, and the road to it. */
function farm(): Group {
  const root = new Group();
  const rows = [];
  for (let row = 0; row < 7; row += 1) for (let n = 0; n < 15; n += 1) rows.push({ x: -0.27 + n * 0.038 + (row % 2) * 0.012, y: 0.036 + 0.02 * Math.sin(n * 0.4), z: -0.02 + row * 0.03, turn: n, size: 0.75 + noise(row * 19 + n) * 0.5 });
  root.add(
    solid(stuff("#3f5a20", 0.95), box(0.6, 0.03, 0.42, 0, 0.015, 0)),
    solid(stuff("#2f4a1a", 0.95, 0, { flat: true }), new IcosahedronGeometry(0.16, 1).scale(1.3, 0.55, 0.62).translate(-0.12, 0.03, -0.12), new IcosahedronGeometry(0.13, 1).scale(1.2, 0.42, 0.6).translate(0.17, 0.03, -0.14)),
    many(new IcosahedronGeometry(0.0145, 0), stuff("#22380f", 0.95, 0, { flat: true }), rows),
    solid(stuff("#ddd6c6", 0.8), box(0.1, 0.055, 0.06, 0.13, 0.058, -0.03), new CylinderGeometry(0.024, 0.024, 0.13, 18).translate(0.225, 0.095, -0.045)),
    solid(stuff("#8a4a2c", 0.85), new ConeGeometry(0.076, 0.04, 4).rotateY(Math.PI / 4).scale(1.05, 1, 0.72).translate(0.13, 0.105, -0.03), new ConeGeometry(0.027, 0.022, 18).translate(0.225, 0.171, -0.045)),
    solid(stuff("#a98d5f", 1), box(0.26, 0.004, 0.022, 0.12, 0.032, 0.19, 0, 0.12, 0)),
  );
  root.name = "Duet:farm";
  return root;
}

interface Wing {
  readonly side: Side;
  readonly root: Group;
  readonly page: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly case_: Mesh;
  readonly mark: Outline;
  readonly caption: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly model: Group;
}

export class DuetTable {
  readonly root = new Group();
  private readonly wings: readonly Wing[];
  private readonly piece = new Group();
  private readonly had = new Map<string, Texture>();
  private readonly asked = new Set<string>();
  /** Pages that did not come, as "side:device": what is missing is never made to look compared. */
  readonly lost = new Set<string>();
  private readonly captions: CanvasTexture[] = [];
  private closed = false;
  private at = 0.5;

  constructor(
    private readonly load: (url: string) => Promise<Texture | null>,
    fonts: Fonts,
    locale: Locale,
    words: DuetWords,
    private readonly blank: Texture,
    private readonly calm: boolean,
  ) {
    this.root.name = "Exhibition:duet";
    const { width, height, gap, middle, back } = SCREENS;
    const brass = stuff("#a07a3c", 0.32, 0.75, { emissive: "#5c3d10", glow: 0.35 });
    // What both hang on: a board behind them, on two posts that come up from behind the bench.
    const wide = width * 2 + gap;
    // Dark whatever lamp is over it: what is read is on it.
    const board = solid(glow("#0c0c0d", 1), box(wide + 0.1, height + 0.44, 0.03, 0, middle + 0.13, back - 0.035), box(0.05, 1.5, 0.05, -0.7, -0.1, back - 0.07), box(0.05, 1.5, 0.05, 0.7, -0.1, back - 0.07));
    board.name = "Duet:board";
    this.root.add(board);

    this.wings = DUET.map((page, index) => {
      const sign = index === 0 ? -1 : 1;
      const root = new Group();
      root.name = `Duet:${page.side}`;
      root.position.set(sign * ((width + gap) / 2), middle, back);
      const plane = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: blank, toneMapped: false }));
      plane.name = `Duet:${page.side}-page`;
      // The phone the page is on, when it is a phone that shows it.
      const case_ = solid(stuff("#060607", 0.35, 0.3), box(height * PHONE + 0.045, height + 0.02, 0.012, 0, 0, -0.008));
      const mark = new Outline(`Duet:${page.side}-mark`);
      mark.root.position.z = 0.012;
      const title = worksOf("projects").find((work) => work.slug === page.slug)?.title ?? "";
      const painted = paintedTexture(1376, 200, (ctx, w) => {
        ctx.fillStyle = INK.signal;
        ctx.font = label(34, fonts);
        track(ctx, 5);
        ctx.fillText(page.name[locale].toUpperCase(), 6, 52);
        track(ctx, 0);
        ctx.fillStyle = INK.paper;
        ctx.font = heading(54, fonts);
        ctx.fillText(title, 6, 122);
        const line = `${words.first}: ${page.first[locale]}`;
        ctx.fillStyle = INK.ash;
        fit(ctx, line, w - 12, 40, 26, (size) => body(size, fonts, 500));
        ctx.fillText(line, 6, 180);
      });
      this.captions.push(painted);
      const caption = wallText(painted, width, width * (200 / 1376));
      caption.name = `Duet:${page.side}-caption`;
      // Over its page: under it stand the models.
      caption.position.set(0, height / 2 + 0.17, 0.006);
      root.add(plane, case_, mark.root, caption);
      this.root.add(root);
      const model = new Group();
      const base = solid(stuff("#141414", 0.5), box(0.68, 0.05, 0.5, 0, 0.025, 0));
      const trim = solid(brass, box(0.69, 0.012, 0.51, 0, 0.004, 0));
      model.add(base, trim);
      model.position.set(sign * 0.88, 0.002, 0.52);
      this.root.add(model);
      return { side: page.side, root, page: plane, case_, mark, caption, model };
    });
    const drone = machine();
    drone.position.y = 0.05;
    drone.scale.setScalar(1.36);
    this.wings[0]!.model.add(drone);
    const land = farm();
    land.position.y = 0.05;
    this.wings[1]!.model.add(land);

    // The rail, its two ends, and the piece.
    const { half, y, z } = RAIL;
    this.root.add(solid(brass, box(half * 2 + 0.06, 0.012, 0.02, 0, y, z), ...[-1, 1].map((side) => box(0.03, 0.07, 0.07, side * (half + 0.06), 0.035, z))));
    this.piece.add(solid(brass, box(0.13, 0.05, 0.085, 0, 0, 0)), solid(glow("#ff8a2a", 1.2), box(0.09, 0.006, 0.05, 0, 0.028, 0)), solid(brass, new TorusGeometry(0.016, 0.005, 8, 20).rotateX(Math.PI / 2).translate(0, 0.034, 0)));
    this.piece.position.set(0, y + 0.02, z);
    this.piece.name = "Duet:piece";
    this.root.add(this.piece);
    this.root.visible = false;
  }

  /** Both pages have come, for the device asked for: what is compared is there to compare. */
  ready(device: DuetDevice): boolean {
    return DUET.every((page) => this.had.has(`${page.side}:${device}`));
  }

  private picture(side: Side, device: DuetDevice): Texture | null {
    const key = `${side}:${device}`;
    const there = this.had.get(key);
    if (there) return there;
    if (!this.asked.has(key)) {
      this.asked.add(key);
      void this.load(pictureOf(DUET.find((page) => page.side === side)!, device)).then((texture) => {
        if (!texture) {
          this.lost.add(key);
          return;
        }
        if (this.closed) texture.dispose();
        else this.had.set(key, texture);
      });
    }
    return null;
  }

  update(delta: number, ask: DuetAsk): void {
    this.root.visible = ask.open;
    if (!ask.open) return;
    const { calm } = this;
    this.at = ease(this.at, ask.at, delta, 14, calm);
    this.piece.position.x = (this.at - 0.5) * 2 * RAIL.half;
    const side = sideAt(ask.at);
    const { width, height, gap } = SCREENS;
    this.wings.forEach((wing, index) => {
      const near = index === 0 ? 1 - ask.at : ask.at;
      const map = this.picture(wing.side, ask.device);
      // The other device's page is fetched only once somebody asks for it.
      const shown = map ?? this.blank;
      if (wing.page.material.map !== shown) {
        wing.page.material.map = shown;
        wing.page.material.needsUpdate = true;
      }
      const tall = ask.device === "phone";
      const [w, h] = tall ? [height * PHONE, height] : [width, height];
      wing.page.scale.set(w, h, 1);
      wing.case_.visible = tall;
      const on = wing.side === side;
      const light = side === null ? 0.62 : 0.3 + 0.67 * clamp01(near * 1.5 - 0.25);
      wing.page.material.color.setScalar(ease(wing.page.material.color.r, map ? light : 0.05, delta, 9, calm));
      const page = DUET.find((each) => each.side === wing.side)!;
      wing.mark.round(on && map ? page.at[ask.device] : null, w, h, tall ? 0.009 : 0.012);
      // Upright, there is room for one: the one that is lit, in the middle.
      const alone = ask.upright;
      const mine = side === null ? index === 0 : on;
      wing.root.visible = !alone || mine;
      wing.root.position.x = alone ? 0 : (index === 0 ? -1 : 1) * ((width + gap) / 2);
      wing.model.scale.setScalar(ease(wing.model.scale.x, on ? 1.1 : 1, delta, 6, calm));
    });
  }

  dispose(): void {
    this.closed = true;
    for (const texture of this.had.values()) texture.dispose();
    this.had.clear();
    for (const wing of this.wings) {
      wing.page.material.map = null;
      wing.mark.dispose();
      disposeWallText(wing.caption);
    }
    for (const caption of this.captions) caption.dispose();
    letGo(this.root);
  }
}
