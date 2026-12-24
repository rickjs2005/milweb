import { Color, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, type CanvasTexture, type Texture } from "three";
import type { Category } from "@/data/categories";
import type { Clip, FilmSection } from "@/data/portfolio";
import { heading, INK, label, paintedTexture, repaint, track, wallText, disposeWallText, body, fit, wrap, type Fonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";
import { flat } from "./frames";
import { ARCHIVE, ARCHIVE_TABS } from "./plan";

/** The words of the archive on the wall. */
export interface ArchiveWords {
  readonly title: string;
  readonly names: Readonly<Record<FilmSection, string>>;
  /** "18 vídeos". */
  readonly count: (films: number) => string;
  /** "Ver todos". */
  readonly all: string;
}

/** Every film of the room on one picture (the sync's atlas): `frames` frames of each, row after row of `columns` cells. */
export interface FilmAtlas {
  readonly picture: Texture;
  readonly columns: number;
  readonly rows: number;
  readonly frames: number;
  readonly films: number;
}

const PIXELS = 220;
/** How bright its pictures are: at rest, and with the visitor at it. */
const BRIGHT = { rest: 0.72, lit: 1 } as const;
/** How long one category's pictures take to give way to the next's (seconds, each way). */
const TURN = 0.18;

/**
 * Where each picture of a row goes: every one as tall as the row, in its film's shape. The row is before
 * whoever stands at its category (`middle`, the category's own), as far as the wall's ends let it.
 */
export function rowOf(films: readonly Pick<Clip, "wide">[], middle: number): { x: number; width: number }[] {
  const { left, right, pictures } = ARCHIVE;
  const long = films.reduce((sum, film) => sum + pictures.height * (film.wide ? 16 / 9 : 9 / 16), 0) + Math.max(0, films.length - 1) * pictures.gap;
  let at = Math.min(left, Math.max(right + long, middle + long / 2));
  return films.map((film) => {
    const width = pictures.height * (film.wide ? 16 / 9 : 9 / 16);
    const x = at - width / 2;
    at -= width + pictures.gap;
    return { x, width };
  });
}

/** Where along the wall a film somebody has put forward is brought: in sight from the desk and from its camera (views.ts, offerView). */
export const FORWARD = -2.2;

/** The same row moved along until one of its films is at `FORWARD`; those the wall's ends would cut are left out (null). */
export function rowWith(films: readonly Pick<Clip, "wide" | "slug">[], middle: number, pick: string | null): ({ x: number; width: number } | null)[] {
  const row = rowOf(films, middle);
  const picked = pick === null ? undefined : row[films.findIndex((film) => film.slug === pick)];
  if (!picked) return row;
  const by = FORWARD - picked.x;
  return row.map(({ x, width }) => (x + by + width / 2 <= ARCHIVE.left + 1e-6 && x + by - width / 2 >= ARCHIVE.right - 1e-6 ? { x: x + by, width } : null));
}

/** How the sheet of every film is laid out: as many to a row as makes its cells as large as fit. */
export function sheetGrid(films: number): { columns: number; rows: number; cell: { width: number; height: number } } {
  const { width, height } = ARCHIVE.sheet;
  let best = { columns: 1, rows: films, cell: { width: 0, height: 0 } };
  for (let columns = 1; columns <= films; columns += 1) {
    const rows = Math.ceil(films / columns);
    const cell = Math.min(width / columns, (height / rows) * (9 / 16));
    if (cell > best.cell.width) best = { columns, rows, cell: { width: cell, height: (cell * 16) / 9 } };
  }
  return best;
}

/**
 * The archive on the left wall: the room's films by what each is for, a few at a time and at reading
 * height. Whoever walks along it has, between the two lines of light, the pictures of the category in
 * front of them; the key opens that category whole. At its end every film of the room is on one
 * sheet, one small picture each — the mosaic that used to run over the wall across the room —: the
 * way to all of them.
 */
export class Archive {
  readonly root = new Group();
  readonly textures: Texture[] = [];
  private readonly tabs: { category: FilmSection; texture: CanvasTexture; mesh: Mesh<PlaneGeometry, MeshBasicMaterial> }[] = [];
  private readonly pictures: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  private readonly captions: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** The line of light under the picture somebody has put forward. */
  private readonly mark: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** The films whose pictures are up, in their places. */
  private row: { slug: string; x: number; width: number }[] = [];
  private readonly sheet: InstancedMesh<PlaneGeometry, MeshBasicMaterial> | null = null;
  private readonly posters = new Map<string, Texture | null>();
  private readonly fetching = new Map<FilmSection, Promise<void>>();
  private readonly owned: { dispose(): void }[] = [];
  private shown: FilmSection;
  private wanted: FilmSection;
  /** The film the row was laid out round, or null; and the one it is to be. */
  private round: string | null = null;
  private forward: string | null = null;
  private turn = 1;
  private lit = 0;
  private gone = false;

  constructor(
    private readonly level: number,
    private readonly categories: readonly Category[],
    private readonly words: ArchiveWords,
    private readonly locale: Locale,
    private readonly fonts: Fonts,
    private readonly fetchPicture: (url: string) => Promise<Texture>,
    atlas: FilmAtlas | null,
    first: FilmSection,
  ) {
    this.root.name = "Archive";
    this.shown = first;
    this.wanted = first;
    const px = (metres: number) => Math.round(metres * PIXELS);

    // The sign: the square of the one colour, the house's name, and what this is.
    const wide = 5.2;
    const sign = wallText(
      paintedTexture(px(wide), px(0.62), (ctx, w, h) => {
        const size = px(ARCHIVE.sign.size);
        const baseline = h * 0.8;
        ctx.fillStyle = INK.signal;
        ctx.fillRect(0, baseline - size * 0.72, size * 0.72, size * 0.72);
        ctx.fillStyle = INK.paper;
        ctx.font = heading(size, fonts);
        track(ctx, -2);
        ctx.fillText("MILWEB", size * 1.02, baseline);
        const after = size * 1.02 + ctx.measureText("MILWEB").width + size * 0.5;
        ctx.fillStyle = INK.ash;
        fit(ctx, words.title.toUpperCase(), w - after, Math.round(size * 0.3), 12, (pixels) => label(pixels, fonts));
        track(ctx, 3);
        ctx.fillText(words.title.toUpperCase(), after, baseline);
      }),
      wide,
      0.62,
    );
    this.hang(sign, ARCHIVE.left - wide / 2, ARCHIVE.sign.baseline + 0.1);

    // The five categories side by side; the one whose pictures are up is lit.
    for (const tab of ARCHIVE_TABS) {
      const texture = paintedTexture(px(tab.width), px(ARCHIVE.tabs.height), () => {});
      const mesh = wallText(texture, tab.width, ARCHIVE.tabs.height);
      mesh.name = `Archive:tab:${tab.category}`;
      this.hang(mesh, tab.x, ARCHIVE.tabs.middle);
      this.tabs.push({ category: tab.category, texture, mesh });
      this.textures.push(texture);
    }

    // The pictures' places, as many as the longest row; and the line under them that names each.
    const longest = Math.max(...categories.map((category) => category.wall.length));
    for (let index = 0; index < longest; index += 1) {
      const material = flat("#ffffff", 1);
      const mesh = new Mesh(new PlaneGeometry(1, 1), material);
      mesh.name = `Archive:picture:${index}`;
      mesh.renderOrder = 2;
      mesh.visible = false;
      this.hang(mesh, 0, ARCHIVE.pictures.middle);
      this.pictures.push(mesh);
      this.owned.push(mesh.geometry, material);
    }
    const room = ARCHIVE.left - ARCHIVE.right;
    this.captions = wallText(paintedTexture(px(room), px(ARCHIVE.captions.height), () => {}), room, ARCHIVE.captions.height);
    this.captions.name = "Archive:captions";
    this.hang(this.captions, (ARCHIVE.left + ARCHIVE.right) / 2, ARCHIVE.captions.middle);

    this.mark = new Mesh(new PlaneGeometry(1, 0.035), flat(INK.signal, 3));
    this.mark.name = "Archive:mark";
    this.mark.renderOrder = 4;
    this.mark.visible = false;
    this.hang(this.mark, 0, ARCHIVE.pictures.middle - ARCHIVE.pictures.height / 2 - 0.03);
    this.owned.push(this.mark.geometry, this.mark.material);

    if (atlas) this.sheet = this.everyFilm(atlas);
    this.paintTabs();
  }

  /** Hangs a flat thing on the wall (it looks into the room, -z). */
  private hang(mesh: Mesh, x: number, y: number): void {
    mesh.position.set(x, this.level + y, ARCHIVE.z - 0.004);
    mesh.rotation.y = Math.PI;
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    this.root.add(mesh);
  }

  /** Every film of the room, one small picture each: one mesh, read from the atlas; its words over it. */
  private everyFilm(atlas: FilmAtlas): InstancedMesh<PlaneGeometry, MeshBasicMaterial> {
    const { sheet } = ARCHIVE;
    const grid = sheetGrid(atlas.films);
    const geometry = new PlaneGeometry(grid.cell.width * 0.92, grid.cell.height * 0.95);
    const cells = new InstancedBufferAttribute(new Float32Array(atlas.films * 2), 2);
    geometry.setAttribute("aCell", cells);
    const material = flat("#ffffff", 1, atlas.picture);
    const size = [1 / atlas.columns, 1 / atlas.rows] as const;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uCellSize = { value: size };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aCell;\nuniform vec2 uCellSize;")
        // The cell's own corner of the atlas, a hair inside its edges so that its neighbours do not bleed in.
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = (aCell + 0.012 + vMapUv * 0.976) * uCellSize;");
    };
    material.customProgramCacheKey = () => "archive-sheet";
    const mesh = new InstancedMesh(geometry, material, atlas.films);
    const matrix = new Matrix4();
    const [w, h] = [grid.columns * grid.cell.width, grid.rows * grid.cell.height];
    for (let film = 0; film < atlas.films; film += 1) {
      const column = film % grid.columns;
      const row = Math.floor(film / grid.columns);
      matrix.makeTranslation(-w / 2 + (column + 0.5) * grid.cell.width, h / 2 - (row + 0.5) * grid.cell.height, 0);
      mesh.setMatrixAt(film, matrix);
      const cell = film * atlas.frames + 1;
      cells.setXY(film, cell % atlas.columns, atlas.rows - 1 - Math.floor(cell / atlas.columns));
    }
    mesh.name = "Archive:every";
    mesh.renderOrder = 2;
    this.hang(mesh, sheet.x, sheet.middle);
    this.owned.push(geometry, material, atlas.picture, { dispose: () => mesh.dispose() });
    const px = (metres: number) => Math.round(metres * PIXELS);
    const title = wallText(
      paintedTexture(px(sheet.width), px(ARCHIVE.tabs.height), (ctx, tw, th) => {
        ctx.fillStyle = INK.signal;
        ctx.font = heading(px(0.15), this.fonts);
        track(ctx, -1);
        const text = `${this.words.all} →`;
        ctx.fillText(text, 0, th * 0.52);
        ctx.fillStyle = INK.ash;
        ctx.font = label(px(0.075), this.fonts);
        track(ctx, 2);
        ctx.fillText(this.words.count(atlas.films).toUpperCase(), 2, th * 0.86, tw);
      }),
      sheet.width,
      ARCHIVE.tabs.height,
    );
    title.name = "Archive:all";
    this.hang(title, sheet.x, ARCHIVE.tabs.middle);
    this.owned.push({ dispose: () => disposeWallText(title) });
    return mesh;
  }

  private paintTabs(): void {
    const { fonts, words } = this;
    for (const tab of this.tabs) {
      const category = this.categories.find((item) => item.id === tab.category)!;
      const on = tab.category === this.wanted;
      repaint(tab.texture, (ctx, w, h) => {
        const pad = 4;
        ctx.fillStyle = on ? INK.signal : INK.smoke;
        ctx.font = label(Math.round(h * 0.2), fonts);
        track(ctx, 2);
        ctx.fillText(category.number, pad, h * 0.5);
        const indent = pad + ctx.measureText(category.number).width + h * 0.14;
        ctx.fillStyle = on ? INK.paper : INK.ash;
        track(ctx, 0);
        fit(ctx, words.names[tab.category], w - indent - h * 0.2, Math.round(h * 0.34), 16, (size) => body(size, fonts, 700));
        ctx.fillText(words.names[tab.category], indent, h * 0.52);
        ctx.fillStyle = on ? INK.ash : INK.smoke;
        ctx.font = label(Math.round(h * 0.19), fonts);
        track(ctx, 2);
        ctx.fillText(words.count(category.films.length).toUpperCase(), indent, h * 0.86);
        if (on) {
          ctx.fillStyle = INK.signal;
          ctx.fillRect(pad, h - 5, w - h * 0.35, 5);
        }
      });
    }
  }

  /** Fetches the pictures of a category, once: only the ones somebody has stood at are ever asked for. */
  load(category: FilmSection): Promise<void> {
    let coming = this.fetching.get(category);
    if (!coming) {
      const films = this.categories.find((item) => item.id === category)?.wall ?? [];
      coming = Promise.all(
        films.map(async (film) => {
          if (!film.image || this.posters.has(film.slug)) return;
          const picture = await this.fetchPicture(film.image).catch(() => null);
          // The room was left meanwhile: nobody will let this one go but us.
          if (this.gone) picture?.dispose();
          else this.posters.set(film.slug, picture);
        }),
      ).then(() => undefined);
      this.fetching.set(category, coming);
    }
    return coming;
  }

  /** Puts a category's pictures up, those that have come; the names under them. */
  private put(category: FilmSection): void {
    const films = (this.categories.find((item) => item.id === category)?.wall ?? []).filter((film) => this.posters.get(film.slug));
    this.round = this.forward;
    const row = rowWith(films, ARCHIVE_TABS.find((tab) => tab.category === category)?.x ?? ARCHIVE.left, this.round);
    this.row = films.map((film, index) => ({ slug: film.slug, x: 0, width: 0, ...row[index] }));
    this.pictures.forEach((mesh, index) => {
      const place = row[index];
      const picture = films[index] ? this.posters.get(films[index]!.slug) : null;
      mesh.visible = Boolean(place && picture);
      if (!place || !picture) return;
      mesh.material.map = picture;
      mesh.material.needsUpdate = true;
      mesh.scale.set(place.width, ARCHIVE.pictures.height, 1);
      mesh.position.x = place.x;
      mesh.updateMatrix();
    });
    const { fonts, locale } = this;
    const scale = PIXELS;
    repaint(this.captions.material.map as CanvasTexture, (ctx, _w, h) => {
      ctx.font = body(Math.round(h * 0.32), fonts, 500);
      ctx.fillStyle = INK.ash;
      row.forEach((place, index) => {
        if (!place) return;
        const x = (ARCHIVE.left - (place.x + place.width / 2)) * scale;
        wrap(ctx, films[index]!.title[locale], place.width * scale - 4, 2).forEach((line, at) => ctx.fillText(line, x, h * (0.38 + at * 0.42)));
      });
    });
  }

  /** The first category's pictures up before the doors open. */
  async open(): Promise<void> {
    await this.load(this.shown);
    this.put(this.shown);
    for (const picture of this.posters.values()) if (picture) this.textures.push(picture);
  }

  /** Which category's pictures are up, or on their way: tests and tools read it. */
  get category(): FilmSection {
    return this.wanted;
  }

  /** A film's picture, once its category's have been fetched; null while it has not come, or did not. */
  poster(slug: string): Texture | null {
    return this.posters.get(slug) ?? null;
  }

  /**
   * One frame. `category` is the one in front of the visitor (null for somebody not at the archive), `room`
   * how lit the room is; `pick` a film somebody has put forward, whose picture is lit and the others go down.
   */
  update(delta: number, category: FilmSection | null, room: number, still: boolean, pick: string | null = null): void {
    if (category && category !== this.wanted) {
      this.wanted = category;
      this.paintTabs();
      void this.load(category);
    }
    this.forward = pick;
    const step = still ? 1 : delta / TURN;
    if (this.shown !== this.wanted || this.round !== this.forward) {
      this.turn = Math.max(0, this.turn - step);
      if (this.turn === 0) {
        const next = this.wanted;
        const films = this.categories.find((item) => item.id === next)?.wall ?? [];
        // They come up when they are here: a row with holes in it says the archive is broken.
        if (films.every((film) => !film.image || this.posters.has(film.slug))) {
          this.shown = next;
          this.put(next);
        }
      }
    } else this.turn = Math.min(1, this.turn + step);
    const wanted = category ? 1 : 0;
    this.lit = still ? wanted : this.lit + (wanted - this.lit) * Math.min(1, delta * 5);
    const bright = (BRIGHT.rest + (BRIGHT.lit - BRIGHT.rest) * this.lit) * room;
    const picked = pick ? this.row.findIndex((place) => place.slug === pick) : -1;
    this.pictures.forEach((mesh, index) => mesh.material.color.setScalar((picked < 0 ? bright : index === picked ? 1.12 : 0.34) * this.turn));
    const place = this.row[picked];
    const marked = place !== undefined && this.turn === 1;
    if (marked && (!this.mark.visible || this.mark.position.x !== place.x)) {
      this.mark.position.x = place.x;
      this.mark.scale.x = place.width;
      this.mark.updateMatrix();
    }
    this.mark.visible = marked;
    this.captions.material.color.setScalar(this.turn * room);
    this.sheet?.material.color.copy(new Color().setScalar(bright));
  }

  dispose(): void {
    this.gone = true;
    for (const picture of this.posters.values()) picture?.dispose();
    this.posters.clear();
    for (const tab of this.tabs) disposeWallText(tab.mesh);
    disposeWallText(this.captions);
    for (const thing of this.owned) thing.dispose();
    this.root.traverse((object) => {
      const mesh = object as Mesh<PlaneGeometry, MeshBasicMaterial>;
      if (mesh.isMesh && mesh.material.map && !this.owned.includes(mesh.material)) mesh.material.map.dispose();
    });
    this.root.clear();
  }
}
