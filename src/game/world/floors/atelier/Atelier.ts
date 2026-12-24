import {
  AdditiveBlending,
  QuadraticBezierCurve3,
  TubeGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
  type CanvasTexture,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import type { QualityTier } from "@/game/quality/profiles";
import { paintedTexture, repaint, type Fonts } from "@/game/world/text";
import { PRESENTATION, type BenchId, type DrawingId } from "@/data/atelier";
import { contactShadowMaterial } from "../lab/shading";
import { NOISE_GLSL } from "../lab/shading";
import { paintInscription, paintNotebookPage, paintPerspective, paintSky, seeded } from "./drawings";
import { loadArt, type Art } from "./art";
import { paintSheet, SHEET_CANVAS, type SheetWords } from "./sheets";
import { collectionObjects } from "./objects";
import { BENCH_SPECS, benchNameAt, BENCHES, collection, INSCRIPTION, LINE, lineLength, MACAW, NOTEBOOK, onWall, pageTab, pencilPath, ROOM, SHEET, SKYLIGHT, SUN, TABLE, TAIL_ON_PAGE, type PlacedSheet } from "./plan";
import { Macaw, macawFrame, matterAt } from "./Macaw";
import { SculptedMacaw, type MacawModel } from "./SculptedMacaw";
import { CoffeeBook } from "./CoffeeBook";
import { Wave } from "./Wave";
import { PaperCity } from "./PaperCity";
import { atelierLink, resetAtelierLink } from "./link";
import { worksOf, type Work } from "@/data/portfolio";
import type { PerspectiveCamera } from "three";
import { BOARDS, furnitureGeometry, shellGeometry } from "./room";
import { ATELIER_LIGHT_GLSL, atelierUniforms, paperMaterial, roomMaterial, type AtelierUniforms } from "./shading";

/** The words the atelier writes in the room. */
export interface AtelierWords {
  /** The room's name, as the far wall says it ("Rascunho"). */
  readonly name: string;
  /** The coffee book's tab: "open project", in the visitor's language. */
  readonly open: string;
  /** The benches' names, as the wall over each says them. */
  readonly benches: Readonly<Record<BenchId, string>>;
  /** What the slip on the notebook under the macaw says: "see every sketch (N)". */
  readonly every: string;
}

/** What the visitor has open on the floor, and the camera they see it with (WorldDirector, each frame). */
export interface AtelierHand {
  readonly panel: string | null;
  readonly camera: PerspectiveCamera;
  /** The canvas's size on the page, in CSS pixels. */
  readonly width: number;
  readonly height: number;
  /** The sketch whose sheet is lit: the one within reach, or the one whose notebook is open. */
  readonly lit?: string | null;
}

/** A sheet of the collection on its bench: its piece, where it hangs, its painting, and how lit it is. */
interface BenchSheet {
  readonly mesh: Mesh;
  /** Its soft shadow on the wall behind. */
  readonly behind: Mesh;
  readonly material: ShaderMaterial;
  readonly texture: CanvasTexture;
  readonly placed: PlacedSheet;
  readonly work: Work;
  readonly drawing: DrawingId;
  readonly words: SheetWords;
  readonly seed: number;
  /** Its illustration: null while it is on its way, or when it did not come (`failed`), or when it has none. */
  art: Art | null;
  /** Whether nothing more is awaited of its illustration: it is here, it failed, or there is none. */
  settled: boolean;
  /** What it carries: nothing yet, the room's own drawing, or all it will ever carry. */
  painted: "no" | "drawing" | "done";
  /** How it hangs out from its rail at rest. */
  readonly lean: number;
  /** How far the visitor at it has it lifted (0 to 1). */
  lifted: number;
  glow: number;
}

/** How far a sheet's foot comes off the wall under the hand of whoever stands at it (radians about its clips: some 5 cm). */
const SHEET_LIFT = 0.046;
/** How long the sheets wait for their illustrations before they hang with the room's own drawings (seconds). */
const ART_PATIENCE = 4;
/** The light over the piece one is at: how strong, how far over its bench and how far off its wall. */
const SPOT = { strength: 5.2, over: 0.98, off: 0.98 } as const;

/** A picture asked for by a print: its element, and whether it has come (or never will). */
interface Picture {
  readonly image: HTMLImageElement;
  ready: boolean;
  failed: boolean;
}

/** How long the floor's pencil line takes to draw itself on the first arrival of the visit (seconds). */
const LINE_SECONDS = 2.4;

/** Whether the room has been presented already in this visit (the line draws itself once). */
let presented = false;

/**
 * The atelier (plan.ts): its shell, its furniture, its light, the pencil line on its floor, the
 * notebook on the table. Built in the floor's own coordinates, its root lifted to the floor.
 */
export class Atelier {
  readonly root = new Group();
  readonly textures: Texture[] = [];
  private readonly shared: AtelierUniforms;
  private readonly materials: Material[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly line: ShaderMaterial;
  private readonly shaft: ShaderMaterial;
  private readonly dust: Points;
  /** The macaw: built on the model when it came, or the one the room draws itself. */
  readonly macaw: Macaw | SculptedMacaw;
  readonly book: CoffeeBook | null;
  readonly wave: Wave;
  readonly city: PaperCity | null;
  private hand: AtelierHand | null = null;
  private startedPresenting = false;
  /** The artist's pencil line to a bench, while it is drawn and for a while after. */
  private guided: { mesh: Mesh; material: ShaderMaterial; drawing: number; time: number } | null = null;
  /** Two or three loose sheets by the notebook, and the corner of its page: they stir in the air the macaw moves. */
  private readonly sheets: Mesh[] = [];
  /** The graphite strands the tail is still drawn with, down to the page: they fade as the tail becomes feathers. */
  private readonly strands: ShaderMaterial;
  /** Seconds since the presentation began, or Infinity once it has been seen. */
  private presenting: number;
  private readonly calm: boolean;
  private readonly fonts: Fonts;
  /** The collection's sheets on their benches, and the pictures their prints have asked for. */
  private readonly benchSheets: BenchSheet[] = [];
  private readonly pictures = new Map<string, Picture>();
  /** The piece the light over the benches is on, or going out over. */
  private spotOn: string | null = null;
  private disposed = false;
  /** The tabs that turn a bench's pages (only on a bench with more than one): the page each shows painted. */
  private readonly pageTabs: { bench: BenchId; pages: number; shown: number; texture: CanvasTexture }[] = [];

  constructor(
    floorY: number,
    fonts: Fonts,
    words: AtelierWords,
    calm: boolean,
    model: MacawModel | null = null,
  ) {
    this.calm = calm;
    this.fonts = fonts;
    this.root.name = "Atelier";
    this.root.position.y = floorY;
    this.shared = atelierUniforms(floorY);
    // The first arrival of the visit draws the line (once the visitor is on stage: see interact);
    // after that, it is already there.
    this.presenting = presented || calm ? Infinity : -1;
    presented = true;

    const room = this.keep(roomMaterial(this.shared));
    // Drawn after everything that stands on them or in front of them (three.js puts opaque things in
    // the order of their materials before their distance, and the room's material is the first made):
    // the furniture after the books, models and pages on it, the walls and floor last of all, so that
    // what is hidden behind is never shaded. Measured on the Intel UHD, the coffee book looked into.
    this.add(new Mesh(this.geo(shellGeometry()), room), "Atelier:shell").renderOrder = 2;
    this.add(new Mesh(this.geo(furnitureGeometry()), room), "Atelier:furniture").renderOrder = 1;

    // The sky through the skylight: bright, warm, a picture on the glass.
    const sky = this.texture(paintedTexture(1024, 512, (ctx, w, h) => paintSky(ctx, w, h)));
    const glass = new Mesh(this.geo(new PlaneGeometry(SKYLIGHT.x1 - SKYLIGHT.x0, SKYLIGHT.z1 - SKYLIGHT.z0).rotateX(Math.PI / 2)), this.keep(new MeshBasicMaterial({ map: sky, toneMapped: false, color: 0xffffff })));
    glass.position.set((SKYLIGHT.x0 + SKYLIGHT.x1) / 2, ROOM.ceiling + 0.72, (SKYLIGHT.z0 + SKYLIGHT.z1) / 2);
    this.add(glass, "Atelier:sky");

    // The far wall: studies of perspective in pencil, and the room's name over them.
    const studies = this.texture(paintedTexture(2048, 1024, (ctx, w, h) => paintPerspective(ctx, w, h)));
    const wallWidth = 15.6;
    const wallHeight = 7.4;
    const drawn = new Mesh(this.geo(new PlaneGeometry(wallWidth, wallHeight).rotateY(Math.PI / 2)), this.keep(paperMaterial(this.shared, studies, { transparent: true })));
    drawn.position.set(ROOM.west + 0.012, 0.45 + wallHeight / 2, -8.55);
    this.add(drawn, "Atelier:studies");
    const letters = this.texture(paintedTexture(1024, 192, (ctx, w, h) => paintInscription(ctx, w, h, fonts, words.name)));
    const inscriptionWidth = INSCRIPTION.height * (1024 / 192);
    const inscription = new Mesh(this.geo(new PlaneGeometry(inscriptionWidth, INSCRIPTION.height).rotateY(Math.PI / 2)), this.keep(paperMaterial(this.shared, letters, { transparent: true, glow: 0.08 })));
    inscription.position.set(ROOM.west + 0.02, INSCRIPTION.y, INSCRIPTION.z);
    this.add(inscription, "Atelier:inscription");

    // The notebook on the table: two pages, the left one with the line the macaw's tail is still drawn with.
    this.addNotebook();

    // Loose sheets by the notebook, studies on them; one is the corner of the page lifting.
    const sketch = this.texture(paintedTexture(256, 256, (ctx, w, h) => paintNotebookPage(ctx, w, h, false, 77)));
    const sheetMaterial = this.keep(paperMaterial(this.shared, sketch, { glow: 0.06, side: DoubleSide }));
    for (const [x, z, turn, size] of [
      [NOTEBOOK.x + 0.55, NOTEBOOK.z - 1.45, 0.4, 0.34],
      [NOTEBOOK.x - 0.35, NOTEBOOK.z + 1.5, -0.7, 0.3],
      [NOTEBOOK.x + 0.15, NOTEBOOK.z - NOTEBOOK.length / 2 + 0.12, 0.1, 0.2],
    ] as const) {
      const sheet = new Mesh(this.geo(new PlaneGeometry(size, size * 1.3).rotateX(-Math.PI / 2)), sheetMaterial);
      sheet.position.set(x, TABLE.height + 0.012, z);
      sheet.rotation.y = turn;
      sheet.userData.rest = { y: sheet.position.y, rx: 0, rz: 0 };
      this.add(sheet, "Atelier:sheet");
      this.sheets.push(sheet);
    }

    // The macaw over the table, and the strands of graphite from its tail down to the page.
    this.macaw = model ? new SculptedMacaw(this.shared, calm, model) : new Macaw(this.shared, calm);
    this.root.add(this.macaw.root);
    this.strands = this.keep(strandMaterial(this.shared));
    const tip = this.macaw instanceof SculptedMacaw ? this.macaw.tailTip : new Vector3(0, -0.72, -MACAW.body.length * 0.52 - MACAW.tail * 0.93).applyMatrix4(macawFrame());
    this.add(new Mesh(this.geo(strandGeometry(tip)), this.strands), "Atelier:strands");

    // The coffee farm's book and the paper city, while the catalogue has their pieces; the wave.
    const coffee = worksOf("sketches").find((work) => work.slug === "imperio-cafe");
    this.book = coffee ? new CoffeeBook(this.shared, fonts, coffee.title, words.open) : null;
    if (this.book) {
      this.root.add(this.book.root);
      this.textures.push(...this.book.textures);
    }
    this.city = worksOf("sketches").some((work) => work.slug === "panico-de-estado") ? new PaperCity(this.shared, calm) : null;
    if (this.city) {
      this.root.add(this.city.root);
      this.textures.push(...this.city.textures);
    }
    this.wave = new Wave(this.shared, atelierLink.pushes, calm);
    this.root.add(this.wave.root);

    // The collection: a sheet for every sketch with a bench, its name over each bench, the pieces' objects.
    this.addCollection(room, words);

    // The pencil line on the floor, from the lifts to the table.
    this.line = this.keep(lineMaterial(this.shared));
    this.line.side = DoubleSide;
    this.add(new Mesh(this.geo(lineGeometry()), this.line), "Atelier:line").renderOrder = 1;
    this.line.uniforms.uDraw!.value = Number.isFinite(this.presenting) ? 0 : 1;

    // The sun's shaft through the air, and the dust in it.
    this.shaft = this.keep(shaftMaterial(this.shared));
    const shaft = this.add(new Mesh(this.geo(shaftGeometry()), this.shaft), "Atelier:shaft");
    shaft.renderOrder = 4;
    this.dust = new Points(this.geo(dustGeometry(260)), this.keep(dustMaterial(this.shared)));
    this.dust.frustumCulled = false;
    this.dust.renderOrder = 5;
    this.add(this.dust, "Atelier:dust");

    // What is heavy leaves a soft dark on the floor under it.
    const shadow = this.keep(contactShadowMaterial(0.5));
    for (const box of [TABLE, ...Object.values(BENCHES)]) {
      const plate = new Mesh(this.geo(new PlaneGeometry(box.x1 - box.x0 + 0.5, box.z1 - box.z0 + 0.5).rotateX(-Math.PI / 2)), shadow);
      plate.position.set((box.x0 + box.x1) / 2, 0.006, (box.z0 + box.z1) / 2);
      plate.renderOrder = 1;
      this.add(plate, `Atelier:contact:${box.id}`);
    }
    void BOARDS;
  }

  /**
   * The collection (plan.ts, BENCH_SPECS): on each bench's rail a sheet for each of its sketches (one
   * geometry for all of them), painted a few frames after the room is built, one a frame; the bench's
   * name painted on the wall over its rail; the pieces' own objects on the benches; and under the
   * macaw, on the notebook's right page, a slip that says how many sketches there are.
   */
  private addCollection(room: ShaderMaterial, words: AtelierWords): void {
    const works = worksOf("sketches");
    const { sheets, pages } = collection(works);
    const geometry = this.geo(sheetGeometry());
    const shadow = this.keep(new MeshBasicMaterial({ map: this.texture(paintedTexture(64, 64, paintSoftShadow)), color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false }));
    const shadowGeometry = this.geo(new PlaneGeometry(SHEET.width + 0.4, SHEET.height + 0.4));
    sheets.forEach((placed) => {
      const work = works.find((each) => each.slug === placed.slug)!;
      const spec = BENCH_SPECS[placed.bench];
      const along = spec.slots[placed.slot]!;
      const words_: SheetWords = { title: work.title, number: String(works.indexOf(work) + 1).padStart(2, "0") };
      const seed = 501 + works.indexOf(work) * 37;
      const drawing = PRESENTATION[work.slug]?.drawing ?? "print";
      const texture = this.texture(paintedTexture(SHEET_CANVAS.width, SHEET_CANVAS.height, () => {})) as CanvasTexture;
      const material = this.keep(paperMaterial(this.shared, texture, { glow: SHEET_GLOW.rest }));
      const mesh = new Mesh(geometry, material);
      const top = onWall(spec.wall, along, spec.rail, SHEET.off);
      mesh.position.set(top.x, top.y, top.z);
      mesh.rotation.order = "YXZ";
      const lean = -(0.02 + seeded(seed)() * 0.025);
      mesh.rotation.set(lean, Math.atan2(top.nx, top.nz), 0);
      mesh.visible = false;
      this.add(mesh, `Atelier:sheet:${work.slug}`);
      const behind = new Mesh(shadowGeometry, shadow);
      const back = onWall(spec.wall, along, spec.rail - SHEET.height / 2 - 0.12, 0.008);
      behind.position.set(back.x, back.y, back.z);
      behind.rotation.y = Math.atan2(top.nx, top.nz);
      behind.visible = false;
      this.add(behind, "Atelier:sheet-shadow");
      const id = PRESENTATION[work.slug]?.art;
      if (!id && drawing === "print" && work.image) this.picture(work.image);
      const sheet: BenchSheet = { mesh, behind, material, texture, placed, work, drawing, words: words_, seed, art: null, settled: !id, painted: "no", lean, lifted: 0, glow: SHEET_GLOW.rest };
      this.benchSheets.push(sheet);
      // Asked for as the floor is built: the room's two pictures of them serve every sheet (art.ts).
      if (id) {
        void loadArt(id)
          .then((art) => {
            if (!this.disposed) sheet.art = art;
          })
          .catch(() => undefined)
          .finally(() => {
            sheet.settled = true;
          });
      }
    });
    // The rails' lamps on the wall: a warm wash behind each bench's sheets and its name.
    const wash = this.keep(new MeshBasicMaterial({ map: this.texture(paintedTexture(128, 64, paintWash)), color: 0xffb878, transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
    // The benches' names, painted on the wall over their rails.
    for (const spec of Object.values(BENCH_SPECS)) {
      if (!sheets.some((placed) => placed.bench === spec.id)) continue;
      const name = words.benches[spec.id].toUpperCase();
      const letters = this.texture(paintedTexture(1024, 160, (ctx, w, h) => paintBenchName(ctx, w, h, this.fonts, name)));
      const plate = new Mesh(this.geo(new PlaneGeometry(2.4, 0.375)), this.keep(paperMaterial(this.shared, letters, { transparent: true, glow: 0.62 })));
      // Over the wash of the lamps: read from the far side of the room.
      plate.renderOrder = 4;
      const middle = (Math.min(...spec.slots) + Math.max(...spec.slots)) / 2;
      const at_ = onWall(spec.wall, benchNameAt(spec.id), spec.rail + 0.42, 0.015);
      plate.position.set(at_.x, at_.y, at_.z);
      plate.rotation.y = Math.atan2(at_.nx, at_.nz);
      this.add(plate, `Atelier:bench-name:${spec.id}`);
      const span = Math.max(...spec.slots) - Math.min(...spec.slots) + SHEET.width + 1.6;
      const light = new Mesh(this.geo(new PlaneGeometry(span, 2.5)), wash);
      const over = onWall(spec.wall, middle, spec.rail - 0.28, 0.01);
      light.position.set(over.x, over.y, over.z);
      light.rotation.y = Math.atan2(over.nx, over.nz);
      light.renderOrder = 3;
      this.add(light, `Atelier:bench-wash:${spec.id}`);
    }
    // A bench with more sketches than slots: its pages, turned at a tab on its rail that says which is shown.
    for (const spec of Object.values(BENCH_SPECS)) {
      if (pages[spec.id] <= 1) continue;
      const texture = this.texture(paintedTexture(256, 128, (ctx, w, h) => paintPageTab(ctx, w, h, this.fonts, 1, pages[spec.id]))) as CanvasTexture;
      const tab = new Mesh(this.geo(new PlaneGeometry(0.36, 0.18)), this.keep(paperMaterial(this.shared, texture, { glow: 0.2 })));
      const at_ = onWall(spec.wall, pageTab(spec.id), spec.rail - 0.25, SHEET.off);
      tab.position.set(at_.x, at_.y, at_.z);
      tab.rotation.y = Math.atan2(at_.nx, at_.nz);
      this.add(tab, `Atelier:page-tab:${spec.id}`);
      this.pageTabs.push({ bench: spec.id, pages: pages[spec.id], shown: 0, texture });
    }
    // The pieces' objects on the benches of stories, archives and showcases.
    const objects = collectionObjects((slug) => works.some((work) => work.slug === slug));
    if (objects) this.add(new Mesh(this.geo(objects), room), "Atelier:objects").renderOrder = 1;
    // The slip on the notebook's right page, read from the lifts' side: "see every sketch (N)".
    const slip = this.texture(paintedTexture(640, 128, (ctx, w, h) => paintSlip(ctx, w, h, this.fonts, words.every)));
    const note = new Mesh(this.geo(new PlaneGeometry(0.62, 0.124).rotateX(-Math.PI / 2).rotateY(Math.PI / 2)), this.keep(paperMaterial(this.shared, slip, { glow: 0.1 })));
    note.position.set(NOTEBOOK.x + NOTEBOOK.depth / 2 - 0.16, TABLE.height + NOTEBOOK.thick + 0.04, NOTEBOOK.z - NOTEBOOK.length / 4 - 0.02);
    note.rotation.y = 0.04;
    this.add(note, "Atelier:every-sketch");
  }

  /** A picture by its address, asked for the first time it is wanted: whether it has come, or never will. */
  private picture(src: string): Picture {
    let picture = this.pictures.get(src);
    if (!picture) {
      const image = new Image();
      image.decoding = "async";
      const entry: Picture = { image, ready: false, failed: false };
      image.onload = () => {
        entry.ready = true;
      };
      image.onerror = () => {
        entry.failed = true;
      };
      image.src = src;
      this.pictures.set(src, entry);
      picture = entry;
    }
    return picture;
  }

  /**
   * The collection each frame: one sheet still to paint is painted — once its illustration has come,
   * or, when that is long in coming or never does, with the room's own drawing (a print once its
   * picture has come), and again if it comes after all; the sheets of each bench's page are hung,
   * the others not. They hang still: only the one within reach, or whose notebook is open, lifts its
   * foot off the wall and is lit, and the light over its bench comes up on its object.
   */
  private updateCollection(delta: number, lit: string | null): void {
    const time = this.shared.uTime.value;
    for (const tab of this.pageTabs) {
      const page = atelierLink.pages[tab.bench] ?? 0;
      if (page === tab.shown) continue;
      tab.shown = page;
      repaint(tab.texture, (ctx, w, h) => paintPageTab(ctx, w, h, this.fonts, page + 1, tab.pages));
    }
    let painted = false;
    for (const sheet of this.benchSheets) {
      const ready = sheet.settled || (sheet.painted === "no" && time > ART_PATIENCE);
      if (sheet.painted !== "done" && ready && !painted) {
        const picture = !sheet.art && sheet.drawing === "print" && sheet.work.image ? this.picture(sheet.work.image) : null;
        if (!picture || picture.ready || picture.failed) {
          // Hanging with the drawing already, and nothing better came: it stays as it is.
          if (sheet.painted === "no" || sheet.art) {
            const image = picture?.ready ? picture.image : null;
            repaint(sheet.texture, (ctx, w, h) => paintSheet(ctx, w, h, sheet.drawing, sheet.words, this.fonts, sheet.seed, image, sheet.art));
            painted = true;
          }
          sheet.painted = sheet.settled ? "done" : "drawing";
        }
      }
      const shown = sheet.painted !== "no" && (atelierLink.pages[sheet.placed.bench] ?? 0) === sheet.placed.page;
      sheet.mesh.visible = shown;
      sheet.behind.visible = shown;
      const here = lit === sheet.work.slug;
      sheet.lifted = this.calm ? Number(here) : sheet.lifted + (Number(here) - sheet.lifted) * (1 - Math.exp(-delta * 7));
      sheet.mesh.rotation.x = sheet.lean - SHEET_LIFT * sheet.lifted;
      sheet.glow += ((here ? SHEET_GLOW.lit : SHEET_GLOW.rest) - sheet.glow) * Math.min(1, delta * 6);
      sheet.material.uniforms.uGlow!.value = sheet.glow;
    }
    // One light for all the benches: it goes out over one piece before it comes up over the next.
    const spot = this.shared.uSpot.value;
    if (this.spotOn !== lit && spot.w < 0.05) {
      this.spotOn = lit;
      const sheet = lit ? this.benchSheets.find((each) => each.work.slug === lit) : undefined;
      if (sheet) {
        const spec = BENCH_SPECS[sheet.placed.bench];
        const over = onWall(spec.wall, spec.slots[sheet.placed.slot]!, 0.9 + SPOT.over, spec.id === "games" ? 2.6 : SPOT.off);
        spot.set(over.x, over.y, over.z, spot.w);
      } else this.spotOn = null;
    }
    const wanted = this.spotOn !== null && this.spotOn === lit ? SPOT.strength : 0;
    spot.w = this.calm ? wanted : spot.w + (wanted - spot.w) * (1 - Math.exp(-delta * (wanted > 0 ? 5 : 11)));
  }

  /** Where a sketch's sheet is (the middle of it, over the floor) and the way its wall faces; null for a sketch with no sheet. */
  sheetAt(slug: string): { x: number; y: number; z: number; nx: number; nz: number } | null {
    const sheet = this.benchSheets.find((each) => each.work.slug === slug);
    if (!sheet) return null;
    const spec = BENCH_SPECS[sheet.placed.bench];
    return onWall(spec.wall, spec.slots[sheet.placed.slot]!, spec.rail - SHEET.height / 2, SHEET.off);
  }

  /** The two pages of the notebook, their gutter dipping to the spine, and its covers under them. */
  private addNotebook(): void {
    const { x, z, length, depth, thick } = NOTEBOOK;
    const top = TABLE.height + thick;
    for (const [side, seed] of [[1, 5], [-1, 9]] as const) {
      const painting = this.texture(paintedTexture(768, 768, (ctx, w, h) => paintNotebookPage(ctx, w, h, side === 1, seed)));
      const page = new Mesh(this.geo(pageGeometry(x, z, top, depth, length / 2, side)), this.keep(paperMaterial(this.shared, painting, { glow: 0.06, side: DoubleSide })));
      this.add(page, side === 1 ? "Atelier:page-left" : "Atelier:page-right");
    }
    // The covers: charcoal board a little larger than the pages, and the block of paper's edge.
    const board = new Mesh(this.geo(new PlaneGeometry(depth + 0.05, length + 0.07).rotateX(-Math.PI / 2)), this.keep(new MeshBasicMaterial({ color: 0x1f1c1a })));
    board.position.set(x, TABLE.height + 0.004, z);
    this.add(board, "Atelier:notebook-cover");
  }

  /** One frame: time for what moves, the line drawing itself on the first arrival. */
  /**
   * Hides what the room's reflection probe has no need of (the macaw, the books, the wave, the city,
   * the dust, the shaft): the probe is photographed whole and at once, and every program it meets is
   * compiled then and there; left out of it, they are compiled after, side by side, off the main
   * thread where the browser can. @returns what shows them again
   */
  hideForProbe(): () => void {
    const kept = new Set(["Atelier:shell", "Atelier:furniture", "Atelier:sky", "Atelier:objects"]);
    const hidden = this.root.children.filter((child) => child.visible && !kept.has(child.name));
    for (const child of hidden) child.visible = false;
    return () => {
      for (const child of hidden) child.visible = true;
    };
  }

  /** What the visitor has open, and the camera: told each frame before the update. */
  interact(hand: AtelierHand | null): void {
    this.hand = hand;
    // On stage, the curtain open: the presentation begins.
    if (hand && this.presenting === -1) {
      this.presenting = 0;
      this.startedPresenting = true;
    }
  }

  /** Whether the presentation has just begun (once): the pencil's sound goes with it. */
  takePresentationStart(): boolean {
    const started = this.startedPresenting;
    this.startedPresenting = false;
    return started;
  }

  update(delta: number): void {
    this.shared.uTime.value += delta;
    const hand = this.hand;
    const panel = hand?.panel ?? null;
    // The macaw: the visitor's hand while it is given life; the wings lifted then, and at the arrival's first moment.
    this.macaw.setStage(panel === "macaw" ? atelierLink.stage : null);
    const arriving = this.presenting > 0.7 && this.presenting < 2.8;
    // The sheets lift and turn in the air the wings move, and settle again.
    const stir = Number.isFinite(this.presenting) ? Math.max(0, Math.sin(Math.min(1, Math.max(0, (this.presenting - 0.9) / 2.2)) * Math.PI)) : panel === "macaw" ? 0.35 : 0;
    this.sheets.forEach((sheet, i) => {
      const t = this.shared.uTime.value * (1.7 + i * 0.4) + i * 2;
      const rest = sheet.userData.rest as { y: number; rx: number; rz: number };
      sheet.position.y = rest.y + stir * (0.05 + i * 0.03) * (0.6 + 0.4 * Math.sin(t));
      sheet.rotation.x = rest.rx + stir * 0.35 * Math.sin(t * 1.3);
      sheet.rotation.z = rest.rz + stir * 0.25 * Math.sin(t);
    });
    this.macaw.lift(panel === "macaw" || arriving);
    this.macaw.update(delta);
    this.updateCollection(delta, hand?.lit ?? null);
    // The wave: the hand over the scene while it is played with, and the panel's pushes.
    const pointer = atelierLink.pointer;
    this.wave.update(delta, panel === "wave" && pointer.active && hand ? { camera: hand.camera, x: pointer.x, y: pointer.y, down: pointer.down } : null, atelierLink.pushes);
    // The paper city rises while its piece is looked at (or its sheet is open from there).
    this.city?.raise(panel === "city");
    this.city?.update(delta, this.calm);
    // Where the tab of "open project" is on the screen while the book is looked into.
    atelierLink.marker = panel === "book" && hand && this.book ? this.screenRect(this.book.tabCorners(), hand) : null;
    atelierLink.report = {
      stage: this.macaw.current,
      wave: this.wave.row.energy,
      city: this.city?.risen ?? 0,
      book: panel === "book" ? 1 : 0,
      hung: this.benchSheets.reduce((count, sheet) => count + (sheet.mesh.visible ? 1 : 0), 0),
    };
    // The tail's strands are the drawing's: as the tail turns to paper and feathers they go.
    this.strands.uniforms.uDrawn!.value = matterAt(0.12, this.macaw.current)[0];
    if (this.guided) {
      const guide = this.guided;
      guide.time += delta;
      if (guide.drawing > 0) {
        const drawn = Math.min(1, guide.time / guide.drawing);
        guide.material.uniforms.uDraw!.value = drawn * drawn * (3 - 2 * drawn);
      }
      // There a while, then it fades: the room's own line stays, this one was only to get there.
      const fade = 1 - Math.min(1, Math.max(0, (guide.time - guide.drawing - 6) / 1.5));
      guide.material.uniforms.uFade!.value = fade;
      if (fade <= 0) this.dropGuide();
    }
    if (Number.isFinite(this.presenting) && this.presenting >= 0) {
      this.presenting += delta;
      const drawn = Math.min(1, Math.max(0, (this.presenting - 0.5) / LINE_SECONDS));
      this.line.uniforms.uDraw!.value = drawn * drawn * (3 - 2 * drawn);
      if (this.presenting > LINE_SECONDS + 1) this.presenting = Infinity;
    }
  }

  /**
   * The artist's pencil line from where the visitor stands to the bench she sends them to: drawn
   * along the floor round the furniture, it stays a while once they are there and then goes.
   * @returns how long it takes to draw (seconds): the visitor is taken there once it has
   */
  guide(from: { x: number; z: number }, to: { x: number; z: number }): number {
    this.dropGuide();
    const points = pencilPath(from, to);
    // A line drawn needs at least three points to bend: the straight way gets a third in its middle.
    const path = points.length > 2 ? points : [points[0]!, { x: (points[0]!.x + points[1]!.x) / 2, z: (points[0]!.z + points[1]!.z) / 2 }, points[1]!];
    const material = lineMaterial(this.shared);
    material.side = DoubleSide;
    material.uniforms.uDraw!.value = this.calm ? 1 : 0;
    const mesh = new Mesh(lineGeometry(path, 29, 0.006), material);
    mesh.name = "Atelier:guide";
    mesh.renderOrder = 2;
    this.root.add(mesh);
    const length = lineLength(path);
    const seconds = this.calm ? 0.4 : Math.min(1.8, Math.max(0.9, length / 10));
    this.guided = { mesh, material, drawing: this.calm ? 0 : seconds, time: 0 };
    return seconds;
  }

  private dropGuide(): void {
    if (!this.guided) return;
    this.root.remove(this.guided.mesh);
    this.guided.mesh.geometry.dispose();
    this.guided.material.dispose();
    this.guided = null;
  }

  /** How far into its first presentation the room is (seconds), or null once it has been presented. */
  get presentation(): number | null {
    return Number.isFinite(this.presenting) ? this.presenting : null;
  }

  /** A modest machine draws less dust and a fainter shaft; the macaw's silhouette and every interaction stay. */
  setTier(tier: QualityTier): void {
    const count = tier === "low" ? 80 : tier === "medium" ? 180 : 260;
    this.dust.geometry.setDrawRange(0, count);
    this.shaft.uniforms.uStrength!.value = tier === "low" ? 0.7 : 1;
    // The model's bird: fewer paper feathers and only its own shadow (the drawn one has none to spare).
    if (this.macaw instanceof SculptedMacaw) this.macaw.setTier(tier);
  }

  /** The box on the screen (CSS pixels) round points of the floor's plan, or null when any is behind the camera. */
  private screenRect(points: Vector3[], hand: AtelierHand): { x: number; y: number; width: number; height: number } | null {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const point of points) {
      const p = point.clone();
      p.y += this.root.position.y;
      p.project(hand.camera);
      if (p.z > 1) return null;
      const x = ((p.x + 1) / 2) * hand.width;
      const y = ((1 - p.y) / 2) * hand.height;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    // Only a tab wholly on the screen is a button: cut by its edge, the panel's own button stands in.
    if (x0 < 4 || y0 < 4 || x1 > hand.width - 4 || y1 > hand.height - 4) return null;
    // Never smaller than a finger (48 px), grown about its middle.
    const width = Math.max(48, x1 - x0);
    const height = Math.max(48, y1 - y0);
    return { x: (x0 + x1) / 2 - width / 2, y: (y0 + y1) / 2 - height / 2, width, height };
  }

  dispose(): void {
    this.disposed = true;
    resetAtelierLink();
    this.dropGuide();
    // Pictures still on their way are let go: nothing waits for them any more.
    for (const picture of this.pictures.values()) {
      picture.image.onload = null;
      picture.image.onerror = null;
    }
    this.pictures.clear();
    this.benchSheets.length = 0;
    this.book?.dispose();
    this.wave.dispose();
    this.city?.dispose();
    this.macaw.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    // Its textures are the floor's to free (FloorRuntime keeps them with its own).
    this.geometries.length = 0;
    this.materials.length = 0;
    this.textures.length = 0;
    this.root.removeFromParent();
    void this.calm;
  }

  private add<T extends Object3D>(object: T, name: string): T {
    object.name = name;
    this.root.add(object);
    return object;
  }
  private keep<T extends Material>(material: T): T {
    this.materials.push(material);
    return material;
  }
  private geo<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }
  private texture(texture: Texture): Texture {
    this.textures.push(texture);
    return texture;
  }
}

/**
 * One page of the notebook, lying on the table: `side` 1 is the left page seen from the lifts (+z
 * of the spine), -1 the right. Its paper dips into the gutter at the spine. uv: u across the page
 * as it is read (left to right), v from its near edge (towards the lifts) to its far one.
 */
function pageGeometry(cx: number, cz: number, top: number, depth: number, width: number, side: 1 | -1): BufferGeometry {
  const across = 24;
  const down = 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= down; j += 1) {
    const v = j / down;
    const x = cx + depth / 2 - v * depth;
    for (let i = 0; i <= across; i += 1) {
      const u = i / across;
      // Distance from the spine: the left page runs from its outer edge (u 0) to the spine (u 1).
      const fromSpine = side === 1 ? (1 - u) * width : u * width;
      const z = cz + side * fromSpine;
      const y = top + 0.03 * (1 - Math.exp(-fromSpine / 0.06)) - 0.004 * (fromSpine / width);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }
  for (let j = 0; j < down; j += 1) {
    for (let i = 0; i < across; i += 1) {
      const a = j * (across + 1) + i;
      const b = a + 1;
      const c = a + across + 1;
      const d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Facing up whichever way the triangles wind.
  const normals = geometry.getAttribute("normal");
  for (let i = 0; i < normals.count; i += 1) if (normals.getY(i) < 0) normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i));
  return geometry;
}

/** A pencil line on the floor: a ribbon along the points (the floor's LINE, from the lifts), smoothed, a little uneven in width, u its length. */
function lineGeometry(points: readonly { x: number; z: number }[] = LINE, seed = 17, lift = 0.004): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map(({ x, z }) => new Vector3(x, lift, z)), false, "centripetal");
  const length = curve.getLength();
  const steps = Math.ceil(length / 0.05);
  const random = seeded(seed);
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const point = new Vector3();
  const tangent = new Vector3();
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    curve.getPointAt(t, point);
    curve.getTangentAt(t, tangent);
    const width = 0.032 * (0.85 + 0.3 * Math.sin(t * 37) * Math.sin(t * 11) + random() * 0.08);
    const nx = -tangent.z;
    const nz = tangent.x;
    positions.push(point.x + nx * width, lift, point.z + nz * width, point.x - nx * width, lift, point.z - nz * width);
    uvs.push(t, 0, t, 1);
    if (i > 0) {
      const a = (i - 1) * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(positions.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  geometry.setIndex(index);
  return geometry;
}

/** The pencil line's crayon: orange, grainy, drawn up to `uDraw` of its length, its tip a little brighter while it draws. */
function lineMaterial(shared: AtelierUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...shared, uDraw: { value: 1 }, uFade: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uFloorY;
      varying vec3 vHall;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uFloorY;
      uniform float uDraw;
      uniform float uFade;
      varying vec3 vHall;
      varying vec2 vUv;
      ${NOISE_GLSL}
      ${ATELIER_LIGHT_GLSL}
      void main() {
        if (vUv.x > uDraw) discard;
        float across = abs(vUv.y - 0.5) * 2.0;
        float grain = labNoise(vec3(vHall.xz * 90.0, 1.0));
        float edge = 1.0 - smoothstep(0.55, 1.0, across + (grain - 0.5) * 0.5);
        float holes = smoothstep(0.18, 0.4, grain);
        float alpha = edge * holes * 0.92 * uFade;
        if (alpha < 0.02) discard;
        vec3 base = vec3(1.0, 0.36, 0.06);
        vec3 colour = base * atelierLight(vHall, vec3(0.0, 1.0, 0.0)) * 1.05 + base * 0.16;
        float tip = smoothstep(uDraw - 0.012, uDraw, vUv.x) * step(uDraw, 0.999);
        colour += vec3(1.0, 0.6, 0.3) * tip * 0.8;
        gl_FragColor = vec4(colour, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/** The sun's shaft: the skylight's opening carried down along the sun's direction to the floor. */
function shaftGeometry(): BufferGeometry {
  const { x0, x1, z0, z1 } = SKYLIGHT;
  const drop = ROOM.ceiling / SUN.y;
  const dx = -SUN.x * drop;
  const dz = -SUN.z * drop;
  const top = [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ] as const;
  const positions: number[] = [];
  for (const [x, z] of top) positions.push(x, ROOM.ceiling, z);
  for (const [x, z] of top) positions.push(x + dx, 0.02, z + dz);
  // Two more sheets through the middle, along and across: the shaft has a body, not only sides.
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  positions.push(mx, ROOM.ceiling, z0, mx, ROOM.ceiling, z1, mx + dx, 0.02, z1 + dz, mx + dx, 0.02, z0 + dz);
  positions.push(x0, ROOM.ceiling, mz, x1, ROOM.ceiling, mz, x1 + dx, 0.02, mz + dz, x0 + dx, 0.02, mz + dz);
  const index = [0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7, 8, 9, 10, 8, 10, 11, 12, 13, 14, 12, 14, 15];
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  return geometry;
}

function shaftMaterial(shared: AtelierUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...shared, uStrength: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uFloorY;
      varying vec3 vHall;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      varying vec3 vHall;
      ${NOISE_GLSL}
      ${ATELIER_LIGHT_GLSL}
      void main() {
        float t = (CEILING - vHall.y) / SUN_DIR.y;
        vec2 q = vHall.xz + SUN_DIR.xz * t;
        vec2 cell = abs(fract((q - SKY_RECT.xz) / PANE) - 0.5) * PANE;
        float bars = smoothstep(0.03, 0.12, min(cell.x, cell.y));
        float streak = 0.65 + 0.35 * labNoise(vec3(q * 1.3, uTime * 0.05));
        float fade = smoothstep(0.0, 1.4, vHall.y) * (1.0 - smoothstep(CEILING - 1.2, CEILING, vHall.y));
        float alpha = 0.022 * bars * streak * fade * uSun * uStrength;
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.52) * alpha, 1.0);
      }
    `,
  });
}

/** Dust in the shaft: points scattered through it, from the skylight down. */
function dustGeometry(count: number): BufferGeometry {
  const random = seeded(23);
  const { x0, x1, z0, z1 } = SKYLIGHT;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const fall = 0.12 + random() * 0.8;
    const drop = (ROOM.ceiling / SUN.y) * fall;
    positions[i * 3] = x0 + random() * (x1 - x0) - SUN.x * drop;
    positions[i * 3 + 1] = ROOM.ceiling - SUN.y * drop;
    positions[i * 3 + 2] = z0 + random() * (z1 - z0) - SUN.z * drop;
    seeds[i] = random();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("seed", new BufferAttribute(seeds, 1));
  return geometry;
}

function dustMaterial(shared: AtelierUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...shared },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uFloorY;
      attribute float seed;
      varying float vLit;
      varying float vSeed;
      ${ATELIER_LIGHT_GLSL}
      void main() {
        vec3 p = position;
        float t = uTime * (0.05 + seed * 0.05) + seed * 40.0;
        p += vec3(sin(t * 1.3) * 0.25, sin(t * 0.7) * 0.18 - fract(uTime * 0.004 + seed) * 0.6, cos(t * 1.1) * 0.25);
        vLit = sunlit(p);
        vSeed = seed;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (1.0 + seed * 1.6) * 14.0 / max(-view.z, 0.8);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uSun;
      varying float vLit;
      varying float vSeed;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = (1.0 - smoothstep(0.2, 1.0, d)) * vLit * uSun * (0.5 + vSeed * 0.5);
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(1.0, 0.85, 0.62) * a, 1.0);
      }
    `,
  });
}


/**
 * The strands of graphite from the macaw's tail to the notebook: a few thin lines, each sagging a
 * little differently, from round the tail's point down to the page where the line was drawn.
 */
function strandGeometry(tip: Vector3): BufferGeometry {
  const page = new Vector3(TAIL_ON_PAGE.x, TABLE.height + NOTEBOOK.thick + 0.03, TAIL_ON_PAGE.z);
  const random = seeded(61);
  const tubes: BufferGeometry[] = [];
  for (let i = 0; i < 7; i += 1) {
    const from = tip.clone().add(new Vector3((random() - 0.5) * 0.3, (random() - 0.5) * 0.2, (random() - 0.5) * 0.3));
    const to = page.clone().add(new Vector3((random() - 0.5) * 0.12, 0, (random() - 0.5) * 0.25));
    const middle = from.clone().lerp(to, 0.5).add(new Vector3((random() - 0.5) * 0.6, -0.3 - random() * 0.5, (random() - 0.5) * 0.6));
    tubes.push(new TubeGeometry(new QuadraticBezierCurve3(from, middle, to), 28, 0.0022 + random() * 0.002, 4, false));
  }
  const positions: number[] = [];
  for (const tube of tubes) {
    const flat = tube.toNonIndexed();
    positions.push(...(flat.getAttribute("position").array as Float32Array));
    flat.dispose();
    tube.dispose();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  return geometry;
}

function strandMaterial(shared: AtelierUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...shared, uDrawn: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDrawn;
      void main() {
        if (uDrawn < 0.02) discard;
        gl_FragColor = vec4(0.22, 0.2, 0.18, 0.7 * uDrawn);
      }
    `,
  });
}

/**
 * A sheet of the collection: hanging from its top edge (y 0, down to its height), facing +z (each is
 * turned to face out of its wall); the paper bows a little across and its lower edge curls out, as a
 * sheet held by two clips does. One geometry for every sheet.
 */
function sheetGeometry(): BufferGeometry {
  const geometry = new PlaneGeometry(SHEET.width, SHEET.height, 6, 8);
  geometry.translate(0, -SHEET.height / 2, 0);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i += 1) {
    const down = -position.getY(i) / SHEET.height;
    const across = position.getX(i) / (SHEET.width / 2);
    position.setZ(i, 0.018 * down * down + 0.006 * Math.cos(across * Math.PI * 0.5));
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** How much of its own light a sheet has: at rest, and with somebody at it. */
const SHEET_GLOW = { rest: 0.13, lit: 0.27 } as const;

/** The lamps' warm light on the wall: brightest a little over the middle, gone before its edges. */
function paintWash(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const image = ctx.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const across = Math.max(0, 1 - Math.pow(Math.abs((x + 0.5) / width - 0.5) * 2, 2.4));
      const v = (y + 0.5) / height;
      const down = Math.max(0, 1 - Math.pow(Math.abs(v - 0.36) / (v < 0.36 ? 0.36 : 0.64), 1.7));
      const light = Math.round(255 * across * down * down);
      const i = (y * width + x) * 4;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = light;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** A bench's name as it is painted on the wall: wide letters in ivory, spaced, an orange rule under them. */
function paintBenchName(ctx: CanvasRenderingContext2D, width: number, height: number, fonts: Fonts, name: string): void {
  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${Math.round(height * 0.56)}px ${fonts.display}`;
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(height * 0.12)}px`;
  ctx.fillStyle = "#f6ecd8";
  ctx.fillText(name, width / 2, height * 0.42);
  const measured = ctx.measureText(name).width;
  ctx.fillStyle = "#ff5a12";
  ctx.fillRect(width / 2 - measured * 0.22, height * 0.8, measured * 0.44, Math.max(3, height * 0.035));
}

/** A bench's page tab: orange paper, which page is shown of how many, and the arrow that turns it. */
function paintPageTab(ctx: CanvasRenderingContext2D, width: number, height: number, fonts: Fonts, page: number, pages: number): void {
  ctx.fillStyle = "#ff5a12";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#fff6ec";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${Math.round(height * 0.46)}px ${fonts.mono}`;
  ctx.fillText(`${page}/${pages} →`, width / 2, height / 2 + 2);
}

/** The slip on the notebook: ivory, its words in graphite and the count in orange, an arrow. */
function paintSlip(ctx: CanvasRenderingContext2D, width: number, height: number, fonts: Fonts, words: string): void {
  ctx.fillStyle = "#f3ead7";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(38, 36, 34, 0.35)";
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, width - 12, height - 12);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = `700 ${Math.round(height * 0.36)}px ${fonts.display}`;
  ctx.fillStyle = "#231f1c";
  const [text, count] = words.includes("(") ? [words.slice(0, words.lastIndexOf("(")).trim(), words.slice(words.lastIndexOf("("))] : [words, ""];
  ctx.fillText(text, height * 0.3, height / 2);
  const after = height * 0.3 + ctx.measureText(`${text} `).width;
  ctx.fillStyle = "#e2531a";
  ctx.fillText(count, after, height / 2);
  ctx.fillText("→", width - height * 0.75, height / 2);
}

/** A soft dark patch: a rectangle whose edges fade out, for a sheet's shadow on the wall. */
function paintSoftShadow(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const image = ctx.createImageData(width, height);
  const fade = (t: number) => {
    const edge = Math.min(t, 1 - t) / 0.32;
    const k = Math.min(1, Math.max(0, edge));
    return k * k * (3 - 2 * k);
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      image.data[i] = 255;
      image.data[i + 1] = 255;
      image.data[i + 2] = 255;
      image.data[i + 3] = Math.round(255 * fade((x + 0.5) / width) * fade((y + 0.5) / height));
    }
  }
  ctx.putImageData(image, 0, 0);
}
