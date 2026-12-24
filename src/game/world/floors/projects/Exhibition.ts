import { AdditiveBlending, AmbientLight, BoxGeometry, CanvasTexture, Color, DataTexture, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PlaneGeometry, RGBAFormat, Scene, SRGBColorSpace, type Object3D, type Texture, type WebGLRenderer } from "three";
import type { Work } from "@/data/portfolio";
import { COLLECTIONS, natureOf, STAGE, stageOf, type CollectionId, type NatureId, type StageWork } from "@/data/stage";
import type { FloorShow } from "@/game/world/places";
import { body, disposeWallText, fit, heading, INK, label, paintedTexture, repaint, track, wallText, type Fonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";
import { VERSIONS, type Place } from "@/data/duet";
import { simOf, type BenchView, type Device, type LeadTo, type Paints, type Sim } from "@/store/show";
import { Stills } from "../studio/Stills";
import { DuetTable, type DuetAsk } from "./DuetTable";
import { FloorLine } from "./FloorLine";
import { hasLayers, LAYERS } from "./layers";
import { Outline, onPanel } from "./outline";
import { cellPart, frameAt, StagePanel, type Picture } from "./panel";
import { BOARD_SIZE, BOARDS } from "./props/boards";
import { box, ease, glow, letGo, shapeOf, smooth, solid, stuff, type PropContext, type PropState, type StageProp } from "./props/kit";
import { arc, company, depth, drone, map, relief, sea, water } from "./props/nature";
import { boxed, divider, house, jewel, lumenHouse, paint, route, vinyl, watch, watchSight, works } from "./props/objects";
import { pieces, prints } from "./props/shelf";

/** What the exhibition writes in the room, in the visitor's language (dictionary: `stage`). */
export interface ExhibitionWords {
  readonly archive: string;
  readonly works: string;
  readonly hint: string;
  readonly collections: Readonly<Record<CollectionId, string>>;
  readonly natures: Readonly<Record<NatureId, string>>;
  readonly devices: Readonly<Record<Device, string>>;
  /** Over the bay of the bench. */
  readonly bench: string;
  /** Over what a page's first action is, on the bench. */
  readonly first: string;
}
/** What the visitor does there, frame by frame (store/show.ts). */
export interface ExhibitionAsk {
  readonly slug: string;
  readonly step: number;
  readonly progress: number;
  readonly sim: Sim;
  readonly plan: boolean;
  readonly part: number | null;
  readonly open: boolean;
  readonly atBench: boolean;
  readonly bench: BenchView;
  readonly device: Device;
  readonly spread: number;
  readonly paints: Paints;
  /** The two pages side by side on the bench. */
  readonly duet: DuetAsk;
  /** Where the line on the floor is lit to, or null. */
  readonly lead: LeadTo | null;
}

/** The three models on Kavita Drones' own shelf, where its picture has them. */
const MODELS: readonly Place[] = [{ x0: 0.105, y0: 0.4, x1: 0.359, y1: 1 }, { x0: 0.373, y0: 0.397, x1: 0.628, y1: 1 }, { x0: 0.641, y0: 0.4, x1: 0.896, y1: 1 }];
/** A page as a phone shows it: its width over its height. */
const PHONE = 390 / 844;

const PROPS: Readonly<Record<StageWork["prop"], (context: PropContext) => StageProp>> = {
  relief, drone, company, sea, map, depth, arc, works, house, route, watch, paint, vinyl, divider, jewel, box: boxed,
  prints, shelf: prints, tone: prints, order: pieces, cards: pieces, skin: pieces, parcel: pieces, feed: pieces, stock: pieces,
};
/** The pages on each device, as they are framed on the bench: how wide each stands, and its own shape. */
const DEVICES: Readonly<Record<Device, { x: number; width: number; shape: number }>> = {
  desktop: { x: -0.42, width: 1.28, shape: 1.6 },
  tablet: { x: 0.56, width: 0.5, shape: 0.75 },
  phone: { x: 0.98, width: 0.27, shape: 0.462 },
};
/** How much of a page's photograph is the page: not the browser's own bar at its edge. */
const PAGE = 0.985;
const VIEWS = [
  { position: [-3.4, 1.9, 15.6], target: [0.7, 2.5, 0], fov: 34 },
  { position: [8.6, 1.35, 6.6], target: [0.4, 1.9, 0], fov: 46 },
  { position: [9.5, 11.5, 11], target: [1.2, 0.9, 0.4], fov: 34 },
] as const;

/** Pictures asked for while a work is on, and let go with it: nothing piles up as works go by. */
class Pictures {
  private readonly asked = new Map<string, Promise<Texture | null>>();
  private closed = false;
  constructor(private readonly load: (url: string) => Promise<Texture>) {}
  readonly get = (url: string): Promise<Texture | null> => {
    const already = this.asked.get(url);
    if (already) return already;
    const asked = this.load(url).then(
      (texture) => {
        if (!this.closed) return texture;
        texture.dispose();
        return null;
      },
      (error) => {
        console.warn("[hq] a picture of the stage did not come:", url, error);
        return null;
      },
    );
    this.asked.set(url, asked);
    return asked;
  };
  get count(): number {
    return this.asked.size;
  }
  close(): void {
    this.closed = true;
    for (const asked of this.asked.values()) void asked.then((texture) => texture?.dispose());
    this.asked.clear();
  }
}

const NONE: ReadonlySet<string> = new Set();
/** One work on the stage: its scene, its pictures. A change of work is a new one of these, and the old one let go. */
interface Set_ {
  readonly work: StageWork;
  readonly prop: StageProp | null;
  readonly pictures: Pictures;
  /** Its pictures by what they are: "step:0", "sheet", "board:1", "layer:2", "desktop"; those that have come. */
  readonly had: Map<string, Texture>;
  /** And those that did not. */
  readonly lost: Set<string>;
  readonly boards: CanvasTexture[];
  boardOf: string;
}

/**
 * The Projects floor as an exhibition (22 Dec 2026): one work at a time on the stage opposite the lifts, with its
 * scene on the plinth; Caio's bench, where the same work is compared by its screens and taken into layers; and the
 * board that says what is in the archive. It draws what the store says (store/show.ts) and decides nothing.
 */
export class Exhibition {
  readonly root = new Group();
  readonly textures: Texture[] = [];
  /** What the floor's mirror need not draw. */
  readonly unmirrored: Object3D[] = [];
  private readonly panel: StagePanel;
  private readonly blank = new DataTexture(new Uint8Array([10, 10, 11, 255]), 1, 1, RGBAFormat);
  private readonly white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, RGBAFormat);
  private readonly plinth = new Group();
  private readonly table = new Group();
  private readonly plate: CanvasTexture;
  private readonly covers: ReadonlyMap<string, Texture>;
  private readonly screens: Record<Device, { holder: Group; page: Mesh<PlaneGeometry, MeshBasicMaterial> }>;
  private readonly sheets: Mesh<PlaneGeometry, MeshBasicMaterial>[];
  private readonly pool: ReturnType<typeof water>;
  private readonly stills = new Stills<"0" | "1" | "2">();
  private readonly owned: (() => void)[] = [];
  private set: Set_ | null = null;
  private slug = "";
  private up = "";
  private atBench = "";
  private time = 0;
  private flow = 0;
  private swaps = 0;
  /** The house's three views, waiting for somebody with a renderer. */
  private wanting = false;
  /** What is written on the archive's board: put out while a work is open, when it would show through the sheet beside it. */
  private index: Object3D | null = null;
  private readonly line: FloorLine;
  /** Places of the picture on the panel that are pointed at. */
  private readonly marks: readonly Outline[];
  /** Kavita's two pages on the bench: made the first time somebody asks for them. */
  private duet: { table: DuetTable; pictures: Pictures } | null = null;

  constructor(
    private readonly show: FloorShow,
    private readonly floorY: number,
    private readonly list: readonly Work[],
    covers: ReadonlyMap<string, Texture>,
    private readonly fonts: Fonts,
    private readonly locale: Locale,
    private readonly words: ExhibitionWords,
    private readonly loadPicture: (url: string) => Promise<Texture>,
    private readonly calm: boolean,
  ) {
    this.root.name = "Exhibition";
    this.covers = covers;
    this.blank.colorSpace = SRGBColorSpace;
    this.blank.needsUpdate = true;
    this.white.needsUpdate = true;
    const { panel, plinth, bench } = show;

    this.panel = new StagePanel(panel.width, panel.height, this.blank);
    this.panel.mesh.position.set(panel.x + 0.012, floorY + panel.centre, panel.z);
    this.panel.mesh.rotation.y = Math.PI / 2;
    this.root.add(this.panel.mesh);
    this.marks = [0, 1].map((index) => {
      const mark = new Outline(`Stage:mark-${index}`);
      mark.root.position.z = 0.02;
      this.panel.mesh.add(mark.root);
      return mark;
    });
    this.line = new FloorLine(floorY, calm);
    this.root.add(this.line.root);
    this.unmirrored.push(this.line.root);

    if (show.sight) {
      const { x, z, side, height } = show.sight;
      const stand = new Group();
      const open = watchSight();
      open.position.y = height + 0.4;
      // Turned to whoever comes out of the lifts, and a little up.
      stand.rotation.y = 1.02;
      open.rotation.x = -0.08;
      stand.add(open, solid(stuff("#1a1613", 0.55), box(side, height - 0.03, side, 0, (height - 0.03) / 2, 0)), solid(glow("#ff4f00", 1.2), box(side + 0.012, 0.012, side + 0.012, 0, 0.05, 0)), solid(stuff("#262019", 0.4), box(side + 0.05, 0.03, side + 0.05, 0, height - 0.015, 0)));
      stand.position.set(x, floorY, z);
      stand.name = "Exhibition:stand";
      this.root.add(stand);
      this.owned.push(() => letGo(stand));
    }

    this.plinth.name = "Exhibition:plinth";
    this.plinth.position.set(plinth.x0 + 0.02, floorY + plinth.height, (plinth.z0 + plinth.z1) / 2);
    this.plinth.rotation.y = Math.PI / 2;
    this.root.add(this.plinth);

    // Whose turn it is, on the plinth's face: read from the lifts.
    this.plate = paintedTexture(2048, 224, () => undefined);
    const plate = wallText(this.plate, 4.9, 0.536);
    plate.name = "Exhibition:plate";
    plate.position.set(plinth.x1 + 0.008, floorY + 0.57, (plinth.z0 + plinth.z1) / 2);
    plate.rotation.y = Math.PI / 2;
    this.root.add(plate);
    this.textures.push(this.plate);
    this.owned.push(() => disposeWallText(plate));

    // The water that runs down off the plinth onto the floor, for the works of the sea: a couple of metres, and no more.
    this.pool = water(6.2, 2.3, "#04161b", "#04161b", true);
    this.pool.mesh.position.set(plinth.x1 + 1.0, floorY + 0.012, (plinth.z0 + plinth.z1) / 2);
    this.pool.mesh.rotation.y = Math.PI / 2;
    this.pool.mesh.visible = false;
    this.pool.mesh.material.blending = AdditiveBlending;
    this.root.add(this.pool.mesh);
    this.unmirrored.push(this.pool.mesh);

    this.table.name = "Exhibition:bench";
    this.table.position.set((bench.x0 + bench.x1) / 2, floorY + bench.height, bench.z0);
    this.root.add(this.table);
    const dark = new MeshBasicMaterial({ color: 0x0d0d0e, toneMapped: false });
    this.owned.push(() => dark.dispose());
    const screen = (device: Device) => {
      const { x, width, shape } = DEVICES[device];
      const height = width / shape;
      const holder = new Group();
      const back = new Mesh(new BoxGeometry(width + 0.04, height + 0.04, 0.022).translate(0, height / 2 + 0.02, -0.013), dark);
      const page = new Mesh(new PlaneGeometry(width, height).translate(0, height / 2 + 0.02, 0), new MeshBasicMaterial({ map: this.blank, toneMapped: false }));
      page.name = `Exhibition:${device}`;
      holder.add(back, page);
      holder.position.set(x, 0.02, 0.34);
      this.table.add(holder);
      return { holder, page };
    };
    this.screens = { desktop: screen("desktop"), tablet: screen("tablet"), phone: screen("phone") };
    this.sheets = [0, 1, 2].map((index) => {
      const sheet = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: this.blank, transparent: true, toneMapped: false }));
      sheet.name = `Exhibition:layer-${index}`;
      sheet.visible = false;
      this.table.add(sheet);
      return sheet;
    });
    this.board();
  }

  /** What is up, for tests and tools: the work, what of it the panel shows, how many pictures it asked for, and how many works have been on. */
  get report(): { slug: string; showing: string; lost: ReadonlySet<string>; pictures: number; swaps: number; ready: boolean } {
    return { slug: this.slug, showing: this.up, lost: this.set?.lost ?? NONE, pictures: this.set?.pictures.count ?? 0, swaps: this.swaps, ready: this.up !== "" };
  }

  /** The pages of the bench that did not come, as "side:device". */
  get duetLost(): readonly string[] {
    return this.duet ? [...this.duet.table.lost] : [];
  }
  /** What the bench compares is there: both pages, on the device asked for. */
  duetReady(device: DuetAsk["device"]): boolean {
    return this.duet?.table.ready(device) ?? false;
  }

  /** The index of the archive, on the fin by the lifts: what there is, by theme, counted from the catalogue. */
  private board(): void {
    const { board } = this.show;
    const px = 300;
    const texture = paintedTexture(Math.round(board.width * px), Math.round(board.height * px), (ctx, w, h) => {
      ctx.fillStyle = INK.signal;
      ctx.font = label(30, this.fonts);
      track(ctx, 6);
      ctx.fillText(this.words.archive.toUpperCase(), 40, 64);
      ctx.fillStyle = INK.paper;
      track(ctx, -3);
      const count = `${this.list.length} ${this.words.works}`;
      fit(ctx, count, w - 80, 118, 60, (size) => heading(size, this.fonts));
      ctx.fillText(count, 36, 178);
      track(ctx, 0);
      const themes = COLLECTIONS.map((id) => ({ id, works: this.list.filter((work) => stageOf(work.slug)?.collection === id) })).filter(({ works: inside }) => inside.length > 0);
      const [columns, top] = [3, 250];
      const rows = Math.ceil(themes.length / columns);
      const [wide, tall] = [(w - 80) / columns, (h - top - 70) / rows];
      themes.forEach(({ id, works: inside }, index) => {
        const x = 40 + (index % columns) * wide;
        const y = top + Math.floor(index / columns) * tall;
        ctx.fillStyle = INK.signal;
        ctx.fillRect(x, y, wide - 40, 3);
        ctx.fillStyle = INK.paper;
        ctx.font = body(30, this.fonts, 700);
        ctx.fillText(this.words.collections[id], x, y + 40);
        ctx.fillStyle = INK.ash;
        const line = Math.min(29, (tall - 62) / Math.max(1, inside.length));
        inside.forEach((work, row) => {
          fit(ctx, work.title, wide - 48, Math.min(23, line - 4), 13, (size) => body(size, this.fonts));
          ctx.fillText(work.title, x, y + 72 + row * line);
        });
      });
      ctx.fillStyle = INK.ash;
      ctx.font = label(22, this.fonts);
      track(ctx, 2);
      ctx.fillText(this.words.hint, 40, h - 26);
    });
    const mesh = wallText(texture, board.width, board.height);
    mesh.name = "Exhibition:board";
    this.index = mesh;
    // The bake gave it a field of its own, five centimetres proud of the wall.
    mesh.position.set(board.x + 0.058, this.floorY + board.centre, board.z);
    mesh.rotation.y = Math.PI / 2;
    this.root.add(mesh);
    this.textures.push(texture);
    this.owned.push(() => disposeWallText(mesh));
  }

  private write(work: Work, item: StageWork): void {
    repaint(this.plate, (ctx, w) => {
      const nature = natureOf(work);
      const line = [nature === "other" ? (work.status?.[this.locale] ?? this.words.natures.other) : this.words.natures[nature], item.collection === "clients" && typeof work.client === "string" ? work.client : this.words.collections[item.collection]].join("  ·  ");
      ctx.font = label(34, this.fonts);
      track(ctx, 3);
      const aside = ctx.measureText(line).width;
      ctx.fillStyle = INK.ash;
      ctx.fillText(line, w - aside - 6, 138);
      ctx.fillStyle = INK.paper;
      track(ctx, -4);
      fit(ctx, work.title, w - aside - 120, 146, 58, (size) => heading(size, this.fonts));
      ctx.fillText(work.title, 4, 150);
      track(ctx, 0);
      ctx.fillStyle = INK.signal;
      ctx.fillRect(6, 196, 150, 7);
    });
  }

  /** Another work: the old scene goes with everything it had asked for, the new one is set with its own cover at once. */
  private change(slug: string): void {
    const item = stageOf(slug);
    const work = this.list.find((each) => each.slug === slug);
    if (!item || !work) return;
    this.strike();
    this.slug = slug;
    this.swaps += 1;
    this.up = "";
    this.atBench = "";
    const pictures = new Pictures(this.loadPicture);
    let prop: StageProp | null = null;
    try {
      prop = PROPS[item.prop]({ work: item, fonts: this.fonts, locale: this.locale, calm: this.calm, load: pictures.get });
      this.plinth.add(prop.root);
    } catch (error) {
      // A scene that cannot be set leaves the work's pictures and its sheet: they are what it is.
      console.warn("[hq] a scene of the stage could not be set:", slug, error);
    }
    this.set = { work: item, prop, pictures, had: new Map(), lost: new Set(), boards: [], boardOf: "" };
    this.wanting = item.prop === "house" && this.stills.count === 0;
    this.write(work, item);
    this.pool.mesh.visible = false;
    this.flow = 0;
  }

  private strike(): void {
    const { set } = this;
    if (!set) return;
    // Nothing on the panel may outlive its own picture: the blank goes up behind the cover that is about to.
    this.panel.put({ map: this.blank, shape: 1 }, true);
    for (const { page } of Object.values(this.screens)) page.material.map = this.blank;
    for (const sheet of this.sheets) {
      sheet.material.map = this.blank;
      sheet.visible = false;
    }
    if (set.prop) {
      this.plinth.remove(set.prop.root);
      set.prop.dispose();
    }
    for (const board of set.boards) board.dispose();
    set.pictures.close();
    this.set = null;
  }

  /** A picture of the work on now, under a name: asked for once; it is there when it has come, and only while the work is still on. */
  private had(name: string, url: string): Texture | null {
    const { set } = this;
    if (!set) return null;
    const there = set.had.get(name);
    if (there) return there;
    void set.pictures.get(url).then((texture) => {
      if (this.set !== set) return;
      if (texture) set.had.set(name, texture);
      else set.lost.add(name);
    });
    return null;
  }

  private boardsFor(ask: ExhibitionAsk): CanvasTexture[] {
    const { set } = this;
    const paints = set ? BOARDS[set.work.slug] : undefined;
    if (!set || !paints) return [];
    const now = JSON.stringify(ask.sim);
    const told = { sim: ask.sim, locale: this.locale, fonts: this.fonts };
    if (set.boards.length === 0) for (const paint_ of paints) set.boards.push(paintedTexture(BOARD_SIZE.width, BOARD_SIZE.height, (ctx) => paint_(ctx, told)));
    else if (set.boardOf !== now) set.boards.forEach((board, index) => repaint(board, (ctx) => paints[index]!(ctx, told)));
    set.boardOf = now;
    return set.boards;
  }

  /** The picture of one place of the work, whatever it is made of; null while it has not come. */
  private pictureAt(index: number, ask: ExhibitionAsk): Picture | null {
    const { set } = this;
    const step = set?.work.steps[index];
    if (!set || !step) return null;
    // What the visitor put together of the work, where it has such a thing: the itinerary, the summary with a model in it.
    if (this.asBoard(index, ask)) return { map: this.boardsFor(ask)[0]!, shape: BOARD_SIZE.width / BOARD_SIZE.height };
    if (step.phone && ask.sim.moved) {
      const map_ = this.had(`fone:${index}`, step.phone);
      return map_ && { map: map_, shape: PHONE, whole: true };
    }
    if (step.image) {
      const map_ = this.had(`step:${index}`, step.image);
      // A page's own bar, at its right edge, is no part of its picture.
      return map_ && { map: map_, shape: shapeOf(map_) * PAGE, part: { u: 0, v: 0, w: PAGE, h: 1 } };
    }
    const boards = this.boardsFor(ask);
    if (boards.length > 0) {
      const board = boards[Math.min(index, boards.length - 1)]!;
      return { map: board, shape: BOARD_SIZE.width / BOARD_SIZE.height };
    }
    const still = set.work.prop === "house" ? this.stills.picture(String(index) as "0") : null;
    return still && { map: still, shape: 16 / 9 };
  }

  /** Whether what is up at a place is painted here from what was chosen, and not a picture of the work. */
  private asBoard(index: number, ask: ExhibitionAsk): boolean {
    const slug = this.set?.work.slug;
    return ask.sim.moved && (slug === "mabrouk-zanzibar" || (slug === "kavita-drones" && this.set!.work.steps[index]?.id === "resumo"));
  }

  /** What of the picture on the panel is pointed at: a model chosen on the shelf; the way to the projects, in each version of the portfolio. */
  private point(ask: ExhibitionAsk): void {
    const { set } = this;
    const { width, height } = this.show.panel;
    const shape = width / height;
    const none = [null, null] as const;
    let places: readonly (Place | null)[] = none;
    if (set && ask.open && set.work.slug === "kavita-drones" && ask.sim.moved && this.up === "step:1") places = [onPanel(MODELS[ask.sim.view]!, 1.6, shape, PAGE), null];
    if (set && ask.open && set.work.prop === "divider") {
      // Each is there only while its own side of the line is.
      const split = this.up === "pair" ? 1 - ask.progress : 1;
      const [before, now] = [onPanel(VERSIONS[0], 1.6, shape, PAGE), onPanel(VERSIONS[1], 16 / 9, shape, PAGE)];
      places = [before && split > before.x1 ? before : null, now && split < now.x0 ? now : null];
    }
    this.marks.forEach((mark, index) => mark.round(places[index] ?? null, width, height, 0.022));
  }

  private put(name: string, picture: Picture | null, at_once = false): void {
    if (!picture || this.up === name) return;
    this.up = name;
    this.panel.put(picture, at_once);
  }

  private showPicture(ask: ExhibitionAsk): void {
    const { set } = this;
    if (!set) return;
    const { work } = set;
    // Its page as a computer shows it, whole; until that has come, the picture its screen on the wall has.
    const page = this.had("desktop", `/portfolio/devices/${work.slug}-desktop.webp`);
    const cover = page ?? this.covers.get(work.slug);
    const resting = page ? "page" : "cover";
    const touched = ask.step >= 0 || ask.progress > 0;
    // At rest, and until anything else has come: the work's own page.
    if (cover && (this.up === "" || (!touched && work.control !== "sim" && !(ask.open && work.control === "pair")))) this.put(resting, { map: cover, shape: shapeOf(cover) * PAGE, part: { u: 0, v: 0, w: PAGE, h: 1 } });
    if (work.control === "sim") {
      const as = ask.sim;
      const first = simOf(work.slug);
      const moved = as.moved !== first.moved || as.view !== first.view || as.count !== first.count;
      if (ask.open || moved) this.put("board", { map: this.boardsFor(ask)[0]!, shape: BOARD_SIZE.width / BOARD_SIZE.height });
      else if (cover) this.put(resting, { map: cover, shape: shapeOf(cover) });
      this.boardsFor(ask);
      return;
    }
    const two = work.control === "pair" || work.prop === "divider";
    if (two && (touched || (ask.open && work.control === "pair"))) {
      const [a, b] = [this.pictureAt(0, ask), this.pictureAt(1, ask)];
      if (!a || !b) return;
      this.panel.compare(a, b, 1 - ask.progress);
      this.up = "pair";
      return;
    }
    if (work.prop === "paint" && ask.paints.on) {
      // The first touched at the left of the line, the second at its right: the same view, under the same light.
      const [a, b] = [this.pictureAt(ask.paints.a!, ask), this.pictureAt(ask.paints.b!, ask)];
      if (!a || !b) return;
      this.panel.compare(a, b, 1 - ask.progress);
      this.up = "pair";
      return;
    }
    if (this.asBoard(Math.max(0, ask.step), ask)) {
      this.put("board", this.pictureAt(Math.max(0, ask.step), ask));
      this.boardsFor(ask);
      return;
    }
    if (!touched) return;
    if (work.control === "dial" && work.sheet && ask.progress > 0) {
      const { sheet } = work;
      const map_ = this.had("sheet", sheet.src);
      const frame = frameAt(ask.progress, sheet.frames);
      if (map_) this.put(`frame:${frame}`, { map: map_, shape: sheet.shape, part: cellPart(sheet.columns, sheet.rows, frame), whole: sheet.shape < 1 }, true);
      return;
    }
    if (work.control === "dial") {
      // Between two places the one goes over into the other, by where the control is and not by time.
      const at = ask.progress * (work.steps.length - 1);
      const from = Math.min(work.steps.length - 1, Math.floor(at));
      const [a, b] = [this.pictureAt(from, ask), this.pictureAt(Math.min(work.steps.length - 1, from + 1), ask)];
      if (!a || !b) {
        const nearest = Math.round(at);
        this.put(`step:${nearest}`, this.pictureAt(nearest, ask));
        return;
      }
      this.panel.between(a, b, smooth((at - from - 0.3) / 0.4));
      this.up = `step:${Math.round(at)}`;
      return;
    }
    const phone = ask.sim.moved && work.steps[ask.step]?.phone !== undefined;
    this.put(`${phone ? "fone" : "step"}:${ask.step}`, this.pictureAt(ask.step, ask));
  }

  /** The bench: the same work's page on each device, or its layers, from the back to the front. */
  private setBench(delta: number, ask: ExhibitionAsk): void {
    const { set } = this;
    if (!set) return;
    this.setDuet(delta, ask);
    const layered = ask.bench === "layers" && hasLayers(set.work.slug);
    for (const device of ["desktop", "tablet", "phone"] as const) {
      const { holder, page } = this.screens[device];
      // The large one is there for whoever goes by; the other two when somebody is at the bench.
      const url = `/portfolio/devices/${set.work.slug}-${device}.webp`;
      const picture = device === "desktop" || ask.atBench ? this.had(device, url) : (set.had.get(device) ?? null);
      if (picture && page.material.map !== picture) {
        page.material.map = picture;
        const uv = page.geometry.getAttribute("uv");
        const wider = shapeOf(picture) / DEVICES[device].shape;
        // From the page's top, in its own proportions.
        for (let index = 0; index < 4; index += 1) uv.setXY(index, ((index % 2) - 0.5) * Math.min(1, 1 / wider) + 0.5, index < 2 ? 1 : 1 - Math.min(1, wider));
        uv.needsUpdate = true;
        page.material.needsUpdate = true;
      }
      holder.visible = !layered && picture !== null && !ask.duet.open;
      const chosen = ask.atBench && ask.device === device;
      holder.position.z = ease(holder.position.z, chosen ? 0.62 : 0.34, delta, 6, this.calm);
      holder.position.y = ease(holder.position.y, chosen ? 0.05 : 0.02, delta, 6, this.calm);
      page.material.color.setScalar(ease(page.material.color.r, !ask.atBench || chosen ? 0.95 : 0.42, delta, 7, this.calm));
      const grown = chosen && device !== "desktop" ? (device === "phone" ? 1.7 : 1.4) : 1;
      holder.scale.setScalar(ease(holder.scale.x, grown, delta, 6, this.calm));
      const wanted = chosen && device !== "desktop" ? 0.62 : DEVICES[device].x;
      holder.position.x = ease(holder.position.x, wanted, delta, 6, this.calm);
    }
    const layers = layered ? LAYERS[set.work.slug]!.layers : [];
    this.sheets.forEach((sheet, index) => {
      const layer = layers[index];
      const plain = layer?.image.startsWith("#") ?? false;
      const picture = !layer ? null : plain ? this.white : this.had(`layer:${index}`, layer.image);
      sheet.visible = picture !== null && !ask.duet.open;
      if (!layer || !picture) return;
      if (sheet.material.map !== picture) {
        sheet.material.map = picture;
        sheet.material.needsUpdate = true;
        sheet.material.color.set(plain ? layer.image : "#ffffff");
        sheet.renderOrder = 4 + index;
      }
      // Together, they are the page; apart, each is itself: the ground at the back, the page's own words in front.
      const wide = index === 1 ? layer.width : 1.3 + (layer.width * (index === 2 ? 0.8 : 1) - 1.3) * ask.spread;
      sheet.scale.set(wide, wide / (plain ? 1.6 : shapeOf(picture)), 1);
      sheet.position.set(-0.12 + (index - 1) * 0.74 * ask.spread, 0.6, ease(sheet.position.z, 0.1 + index * (0.03 + 0.34 * ask.spread), delta, 9, this.calm));
      sheet.material.opacity = index === 2 ? 0.9 : 1;
    });
  }

  /** Kavita's two pages: made when they are first asked for, and let go when the bench is left. */
  private setDuet(delta: number, ask: ExhibitionAsk): void {
    if (ask.duet.open && !this.duet) {
      const pictures = new Pictures(this.loadPicture);
      this.duet = { pictures, table: new DuetTable(pictures.get, this.fonts, this.locale, { first: this.words.first }, this.blank, this.calm) };
      this.table.add(this.duet.table.root);
    }
    if (!this.duet) return;
    if (ask.duet.open) this.duet.table.update(delta, ask.duet);
    else this.clearDuet();
  }
  private clearDuet(): void {
    if (!this.duet) return;
    this.table.remove(this.duet.table.root);
    this.duet.table.dispose();
    this.duet.pictures.close();
    this.duet = null;
  }

  update(delta: number, ask: ExhibitionAsk): void {
    this.time += delta;
    this.line.update(delta, ask.lead, this.time);
    if (ask.slug !== this.slug) this.change(ask.slug);
    const { set } = this;
    if (!set) return;
    const state: PropState = { step: ask.step, progress: ask.progress, sim: ask.sim, plan: ask.plan, part: ask.part, open: ask.open };
    if (this.index) this.index.visible = !ask.open;
    this.showPicture(ask);
    this.point(ask);
    this.panel.update(delta, this.calm);
    set.prop?.update(delta, state, this.time);
    this.panel.sink(set.prop?.deep?.(state) ?? 0);
    this.panel.dim(set.prop?.dim?.() ?? 0);
    // The sea comes down to the floor for whoever opens it, and goes back when they leave.
    const wet = set.work.prop === "sea" || set.work.prop === "depth";
    this.flow = ease(this.flow, wet && ask.open ? 1 : 0, delta, 1.4, this.calm);
    this.pool.mesh.visible = this.flow > 0.01;
    if (this.pool.mesh.visible) {
      this.pool.mesh.material.uniforms.uTime!.value = this.calm ? 4 : this.time;
      this.pool.mesh.material.uniforms.uFade!.value = this.flow;
    }
    this.setBench(delta, ask);
  }

  /** What only a renderer can make: the house from its three places, once, the first time its work is on. */
  develop(gl: WebGLRenderer): void {
    if (!this.wanting) return;
    this.wanting = false;
    const scene = new Scene();
    scene.background = new Color("#b9c7d3");
    const { root } = lumenHouse();
    const ground = new Mesh(new PlaneGeometry(160, 160).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#8f9184" }));
    const sun = new DirectionalLight("#ffe0b8", 3.1);
    sun.position.set(-9, 12, 14);
    scene.add(root, ground, sun, new HemisphereLight("#cfe0f0", "#6f675a", 0.85), new AmbientLight("#ffffff", 0.08));
    this.stills.take(gl, scene, VIEWS.map((view, index) => ({ name: String(index) as "0", view })), []);
    letGo(root);
    ground.geometry.dispose();
    ground.material.dispose();
    this.up = "";
  }

  dispose(): void {
    this.strike();
    this.clearDuet();
    this.line.dispose();
    for (const mark of this.marks) mark.dispose();
    this.panel.dispose();
    this.stills.dispose();
    this.pool.mesh.geometry.dispose();
    this.pool.mesh.material.dispose();
    for (const { holder } of Object.values(this.screens)) for (const mesh of holder.children as Mesh[]) mesh.geometry.dispose();
    for (const { page } of Object.values(this.screens)) page.material.dispose();
    for (const sheet of this.sheets) {
      sheet.geometry.dispose();
      sheet.material.dispose();
    }
    for (const release of this.owned) release();
    this.owned.length = 0;
    this.blank.dispose();
    this.white.dispose();
    this.root.clear();
  }
}
/** Every work of the stage has its scene: read by the tests. */
export const SCENES = STAGE.map((item) => ({ slug: item.slug, made: item.prop in PROPS }));
