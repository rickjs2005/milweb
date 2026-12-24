import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, ConeGeometry, DoubleSide, ExtrudeGeometry, Group, IcosahedronGeometry, Mesh, Shape, Vector3, type Material, type Texture } from "three";
import { paintedTexture, type Fonts } from "@/game/world/text";
import { at, Kit, rod } from "../lab/hardware";
import { paintCoffeePage, paintTab, seeded } from "./drawings";
import { BENCHES, COFFEE_BOOK } from "./plan";
import { paperMaterial, roomMaterial, TONE, type AtelierUniforms } from "./shading";

/**
 * The coffee farm's book on the bench of concepts (the second reference): open, its spine along
 * the bench's depth. Its left page — seen from the bench — carries the piece's name, a drawing of
 * the coffee plant and the pencil's contour lines; at the fold the lines rise in layers of paper;
 * the right page is the farm itself, in paper and card: the hills of Minas folded behind, rows of
 * coffee bushes with red cherries on terraces, a white house with a roof of clay tiles, a tree, and
 * the orange line become a road. "Open project" is an orange tab on the left page.
 */

const TOP = BENCHES.coffee.height;
const { x: CX, z: CZ, width: W, depth: D } = COFFEE_BOOK;
/** The right page, under the farm: from its outer edge (-x) to the spine. */
const RIGHT = { x0: CX - W / 2, x1: CX - 0.015 };
const NEAR = CZ - D / 2;
const FAR = CZ + D / 2;
/** The page's paper over the bench. */
const PAGE_Y = TOP + 0.045;

/** The tab of "open project": where its middle is on the left page, how big it is, how it is turned. */
export const TAB = { x: CX + W * 0.31, z: NEAR + D * 0.14, width: 0.26, depth: 0.065, turn: 0.1 } as const;

/** A page lying open: u across it as it is read (from its outer edge to the spine on the left page), v from the near edge to the far. */
function openPage(side: 1 | -1): BufferGeometry {
  const across = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const width = W / 2 - 0.015;
  for (let j = 0; j <= 1; j += 1) {
    const z = j === 0 ? NEAR : FAR;
    for (let i = 0; i <= across; i += 1) {
      const u = i / across;
      // On the left page u runs from the outer edge (+x) to the spine; on the right, from the spine to the outer edge (-x).
      const fromSpine = side === 1 ? (1 - u) * width : u * width;
      const x = CX + side * (0.015 + fromSpine);
      const y = PAGE_Y + 0.022 * (1 - Math.exp(-fromSpine / 0.05)) - 0.006 * (fromSpine / width);
      positions.push(x, y, z);
      uvs.push(u, j);
    }
  }
  for (let i = 0; i < across; i += 1) index.push(i, i + across + 1, i + 1, i + 1, i + across + 1, i + across + 2);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute("normal");
  for (let i = 0; i < normals.count; i += 1) if (normals.getY(i) < 0) normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i));
  return geometry;
}

/** A layer of paper with a wavy edge towards the far side: a terrace of the hills. */
function terrace(x0: number, x1: number, z0: number, z1: number, y: number, thick: number, seed: number): BufferGeometry {
  const random = seeded(seed);
  // Drawn on the plane as (x, -z): laid flat by a quarter turn about x, its thickness goes up.
  const shape = new Shape();
  const steps = 10;
  shape.moveTo(x0, -z0);
  shape.lineTo(x1, -z0);
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = x1 + (x0 - x1) * t;
    const z = z1 + Math.sin(t * Math.PI * 2.2 + seed) * 0.03 + (random() - 0.5) * 0.012;
    shape.lineTo(x, -z);
  }
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 1 });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, y, 0);
  return geometry;
}

export class CoffeeBook {
  readonly root = new Group();
  readonly textures: Texture[] = [];
  private readonly materials: Material[] = [];
  private readonly geometries: BufferGeometry[] = [];

  constructor(shared: AtelierUniforms, fonts: Fonts, title: string, open: string) {
    this.root.name = "Atelier:coffee-book";
    // The book is drawn from the top down (looked into, it fills the screen, and each layer hidden under
    // the one above is then never shaded): first the farm and what stands on it, the highest terrace
    // before the lower ones; then the two pages; last the blocks of paper and the covers under them.
    // The covers: brown board a little larger than the pages, the block of paper's edges on each side.
    const base = new Kit();
    base.add(new BoxGeometry(W / 2 - 0.02, 0.032, D - 0.01), TONE.paper, { place: at(CX + W / 4, TOP + 0.028, CZ) });
    base.add(new BoxGeometry(W / 2 - 0.02, 0.032, D - 0.01), TONE.paper, { place: at(CX - W / 4, TOP + 0.028, CZ) });
    base.add(new BoxGeometry(W + 0.05, 0.012, D + 0.04), TONE.woodDark, { place: at(CX, TOP + 0.006, CZ) });

    const kit = new Kit();
    const random = seeded(2024);
    const layers = 4;
    // The hills of Minas, folded paper: ridges of triangles, darker behind.
    for (let i = 0; i < 7; i += 1) {
      const x = RIGHT.x0 + 0.06 + i * 0.1 + (random() - 0.5) * 0.04;
      const height = 0.09 + random() * 0.11;
      const ridge = new ConeGeometry(0.1 + random() * 0.05, height, 4, 1);
      kit.add(ridge, i % 3 === 0 ? TONE.bush : i % 3 === 1 ? TONE.leaf : TONE.meadow, { place: at(x, PAGE_Y + 0.064 + height / 2, FAR - 0.1 - random() * 0.06, 0, Math.PI / 4 + (random() - 0.5) * 0.4, 0) });
    }
    // Rows of coffee bushes along the terraces, red cherries on most.
    for (let row = 0; row < 7; row += 1) {
      const layer = Math.min(layers - 1, Math.floor(row / 2));
      const z = NEAR + 0.1 + row * 0.08;
      const y = PAGE_Y + layer * 0.016 + 0.014;
      const count = 9 - Math.floor(row / 2);
      for (let k = 0; k < count; k += 1) {
        const x = RIGHT.x0 + 0.06 + k * 0.065 + (row % 2) * 0.03 + Math.sin(row * 1.7 + k * 0.6) * 0.012;
        if (x > RIGHT.x1 - 0.1) continue;
        const bush = new IcosahedronGeometry(0.024 + random() * 0.006, 0);
        bush.scale(1, 0.85, 1);
        kit.add(bush, TONE.bush, { place: at(x, y + 0.02, z + Math.sin(k) * 0.008) });
        if (random() < 0.7) {
          for (let c = 0; c < 3; c += 1) {
            kit.add(new IcosahedronGeometry(0.0065, 0), TONE.berry, { place: at(x + (random() - 0.5) * 0.04, y + 0.022 + random() * 0.015, z + (random() - 0.5) * 0.04) });
          }
        }
      }
    }
    // The house: white walls, a roof of clay, on the highest terrace; a tree beside it.
    const house = { x: RIGHT.x0 + 0.26, z: FAR - 0.24, y: PAGE_Y + 3 * 0.016 + 0.014 };
    kit.add(new BoxGeometry(0.16, 0.065, 0.085), TONE.plaster, { place: at(house.x, house.y + 0.0325, house.z) });
    const roof = new ConeGeometry(0.11, 0.05, 4, 1);
    roof.scale(1.2, 1, 0.7);
    kit.add(roof, TONE.terracotta, { place: at(house.x, house.y + 0.09, house.z, 0, Math.PI / 4, 0) });
    for (let i = 0; i < 3; i += 1) kit.add(new BoxGeometry(0.018, 0.026, 0.002), TONE.woodDark, { place: at(house.x - 0.05 + i * 0.05, house.y + 0.03, house.z - 0.043) });
    kit.add(rod(0.008, 0.16, "y", 6), TONE.woodDark, { place: at(house.x - 0.18, house.y + 0.08, house.z + 0.04) });
    const canopy = new IcosahedronGeometry(0.085, 1);
    canopy.scale(1.25, 0.7, 1.1);
    kit.add(canopy, TONE.leaf, { place: at(house.x - 0.18, house.y + 0.19, house.z + 0.04) });
    // The road: the orange line, gone to clay, from the fold up to the house.
    const road = new CatmullRomCurve3([
      new Vector3(RIGHT.x1 - 0.02, PAGE_Y + 0.004, NEAR + 0.22),
      new Vector3(RIGHT.x1 - 0.14, PAGE_Y + 0.02, NEAR + 0.36),
      new Vector3(RIGHT.x0 + 0.42, PAGE_Y + 0.036, NEAR + 0.52),
      new Vector3(house.x + 0.06, house.y + 0.002, house.z - 0.08),
    ]);
    const roadPoints = road.getPoints(30);
    for (let i = 1; i < roadPoints.length; i += 1) {
      const a = roadPoints[i - 1]!;
      const b = roadPoints[i]!;
      const length = a.distanceTo(b);
      const piece = new BoxGeometry(0.026, 0.004, length + 0.004);
      const middle = a.clone().add(b).multiplyScalar(0.5);
      kit.add(piece, TONE.orange, { place: at(middle.x, middle.y + 0.006, middle.z, 0, Math.atan2(b.x - a.x, b.z - a.z), 0) });
    }
    // The farm on the right page: terraces rising towards the far side, the hills folded behind them.
    for (let i = layers - 1; i >= 0; i -= 1) {
      const z0 = NEAR + 0.04 + i * 0.03;
      const z1 = NEAR + D * (0.42 + i * 0.13);
      kit.add(terrace(RIGHT.x0 + 0.03, RIGHT.x1 - 0.08 - i * 0.015, z0, z1, PAGE_Y + i * 0.016, 0.014, i + 3), i % 2 === 0 ? TONE.meadow : TONE.leaf);
    }
    // At the fold, the pencil's contour lines lifting off the left page as strips of paper.
    for (let i = 0; i < 6; i += 1) {
      const z0 = NEAR + 0.25 + i * 0.07;
      kit.add(terrace(CX - 0.12 - i * 0.01, CX + 0.06, z0, z0 + 0.05, PAGE_Y + 0.004 + i * 0.004, 0.004, 40 + i), TONE.paper);
    }
    // Beside the book: a potted branch of the coffee plant, a pencil and two beans.
    const pot = { x: CX + W / 2 + 0.22, z: FAR - 0.12 };
    kit.add(rod(0.07, 0.12, "y", 12, 0.085), TONE.terracotta, { place: at(pot.x, TOP + 0.06, pot.z) });
    for (let i = 0; i < 10; i += 1) {
      const leaf = new IcosahedronGeometry(0.06, 0);
      leaf.scale(1.4, 0.18, 0.62);
      const a = (i / 10) * Math.PI * 2;
      kit.add(leaf, TONE.bush, { place: at(pot.x + Math.cos(a) * 0.08, TOP + 0.2 + i * 0.025, pot.z + Math.sin(a) * 0.08, 0.3 * Math.sin(a), a, 0.4) });
    }
    for (let i = 0; i < 12; i += 1) kit.add(new IcosahedronGeometry(0.014, 0), TONE.berry, { place: at(pot.x + (random() - 0.5) * 0.1, TOP + 0.2 + random() * 0.18, pot.z + (random() - 0.5) * 0.1) });
    kit.add(rod(0.0055, 0.18, "z", 6), TONE.orange, { place: at(CX + 0.05, TOP + 0.006, NEAR - 0.14, 0, 0.6, 0) });
    kit.add(new ConeGeometry(0.0055, 0.025, 6), TONE.wood, { place: at(CX + 0.05 - Math.sin(0.6) * 0.1, TOP + 0.006, NEAR - 0.14 - Math.cos(0.6) * 0.1, Math.PI / 2, 0.6, 0) });
    for (let i = 0; i < 2; i += 1) {
      const bean = new IcosahedronGeometry(0.012, 1);
      bean.scale(1.3, 0.6, 1);
      kit.add(bean, TONE.woodDark, { place: at(CX - 0.32 - i * 0.05, TOP + 0.007, NEAR - 0.12 + i * 0.03, 0, i * 0.8, 0) });
    }
    const farmMaterial = this.keep(roomMaterial(shared, DoubleSide));
    const things = new Mesh(this.geo(kit.build()), farmMaterial);
    things.name = "Atelier:coffee-farm";
    things.renderOrder = -2;
    this.root.add(things);
    const block = new Mesh(this.geo(base.build()), farmMaterial);
    block.name = "Atelier:coffee-book";
    this.root.add(block);

    // The left page, painted; the right page under the farm, plain paper.
    const page = this.texture(paintedTexture(1024, 1300, (ctx, w, h) => paintCoffeePage(ctx, w, h, title)));
    const left = new Mesh(this.geo(openPage(1)), this.keep(paperMaterial(shared, page, { glow: 0.24, side: DoubleSide })));
    left.name = "Atelier:coffee-page";
    left.renderOrder = -1;
    this.root.add(left);
    const plain = this.texture(paintedTexture(64, 64, (ctx, w, h) => {
      ctx.fillStyle = "#efe6d2";
      ctx.fillRect(0, 0, w, h);
    }));
    const right = new Mesh(this.geo(openPage(-1)), this.keep(paperMaterial(shared, plain, { glow: 0.2, side: DoubleSide })));
    right.renderOrder = -1;
    this.root.add(right);

    // The tab of "open project": orange paper laid on the page, a little turned.
    const tabTexture = this.texture(paintedTexture(512, 128, (ctx, w, h) => paintTab(ctx, w, h, open, fonts)));
    const tab = new Mesh(this.geo(tabGeometry()), this.keep(paperMaterial(shared, tabTexture, { glow: 0.12, side: DoubleSide })));
    tab.name = "Atelier:coffee-tab";
    tab.renderOrder = -3;
    this.root.add(tab);
  }

  /** The tab's four corners on the floor's plan (over the floor): where the panel lays its button. */
  tabCorners(): Vector3[] {
    const c = Math.cos(TAB.turn);
    const s = Math.sin(TAB.turn);
    const y = PAGE_Y + 0.03;
    // Read from the bench (looking +z), the tab's length runs along -x, its depth along +z.
    return [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, b]) => {
      const lx = (a! * TAB.width) / 2;
      const lz = (b! * TAB.depth) / 2;
      return new Vector3(TAB.x - (lx * c - lz * s), y, TAB.z + (lx * s + lz * c));
    });
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.root.removeFromParent();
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

/** The tab: a strip of paper on the page, read from the bench (its text runs along -x), u along it, v across. */
function tabGeometry(): BufferGeometry {
  const corners = [
    [-1, -1, 0, 0],
    [1, -1, 1, 0],
    [1, 1, 1, 1],
    [-1, 1, 0, 1],
  ];
  const c = Math.cos(TAB.turn);
  const s = Math.sin(TAB.turn);
  const y = PAGE_Y + 0.03;
  const positions: number[] = [];
  const uvs: number[] = [];
  for (const [a, b, u, v] of corners) {
    const lx = (a! * TAB.width) / 2;
    const lz = (b! * TAB.depth) / 2;
    positions.push(TAB.x - (lx * c - lz * s), y, TAB.z + (lx * s + lz * c));
    uvs.push(u!, v!);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  return geometry;
}
