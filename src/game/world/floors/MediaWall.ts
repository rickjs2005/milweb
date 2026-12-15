import { Color, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, type Texture } from "three";
import { INK } from "@/game/world/text";

/**
 * The video wall of the media floor (15 Dec 2026, Rick, of the wall of posters by the lifts: "do
 * outro lado poderia ser igual aquela tela jornal nacional com monte imagens passando", with a
 * picture of a hall whose walls are screens from end to end). Over the Content Wall's posters,
 * the whole width of the back wall, a band of upright screens in three rows; each row runs along
 * the wall, the middle one the other way, and goes on under the side walls, so a screen comes in
 * from under one wall and goes out under the other with another film on it. Each screen goes
 * through three frames of its film as if it played. The posters under it are as they were.
 *
 * All the screens are one mesh, read from one picture (the sync's atlas: three frames of every
 * film): one draw, however many screens. A visitor who asked for less motion gets a wall that
 * stays as it is.
 */
export const MEDIA_WALL = {
  /** The band, over the floor: its foot (clear of the tallest poster's panel, 3.67) and its top (under the ceiling, 6.3). */
  bottom: 3.95,
  top: 6.05,
  rows: 3,
  /** A screen: upright, as a phone. */
  tile: { width: 0.35, height: 0.622 },
  /** Between two screens, where the black of the wall shows. */
  gap: 0.045,
  /** How far the screens stand off the wall. */
  out: 0.03,
  /** How far past each side wall the rows run, hidden in it. */
  overrun: 0.8,
  /** Metres a second each row runs, + to the right as one faces the wall. */
  speeds: [-0.16, 0.11, -0.13],
  /** Seconds a screen shows each frame of its film. */
  frame: 1.7,
  /** How bright the screens are at rest (under full white, as the posters are). */
  level: 0.8,
  /** A step between the films of neighbouring screens, and between one lap and the next, so that no two side by side repeat. */
  stride: 7,
} as const;

/** The atlas the screens read from: `frames` frames of each film, row after row of `columns` cells. */
export interface WallAtlas {
  readonly picture: Texture;
  readonly columns: number;
  readonly rows: number;
  readonly frames: number;
  readonly films: number;
}

/** One screen: its row, where along the row it starts, which film it starts with, and when its frames change. */
interface Screen {
  readonly row: number;
  readonly start: number;
  readonly film: number;
  readonly phase: number;
}

/** The middles of the rows over the floor, top row first. */
export function wallRows(): number[] {
  const { bottom, top, rows, tile, gap } = MEDIA_WALL;
  const total = rows * tile.height + (rows - 1) * gap;
  const first = top - (top - bottom - total) / 2 - tile.height / 2;
  return Array.from({ length: rows }, (_, index) => first - index * (tile.height + gap));
}

/** Which cell of the atlas a screen shows: its film after `lap` laps, and the frame it is on. */
export function cellOf(film: number, lap: number, frame: number, atlas: Pick<WallAtlas, "films" | "frames">): number {
  const shown = (((film + lap * MEDIA_WALL.stride) % atlas.films) + atlas.films) % atlas.films;
  return shown * atlas.frames + (((frame % atlas.frames) + atlas.frames) % atlas.frames);
}

export class MediaWall {
  readonly root = new Group();
  private readonly mesh: InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly cells: InstancedBufferAttribute;
  private readonly screens: Screen[] = [];
  private readonly span: number;
  private readonly pitch: number;
  private readonly left: number;
  private readonly rowsY: number[];
  /** The plane the screens stand in, just off the wall. */
  private readonly plane: number;
  private readonly matrix = new Matrix4();
  private readonly owned: { dispose(): void }[] = [];
  private time = 0;

  /**
   * @param wall the back wall: from `west` to `east`, at `z`, its face looking +z; `level` is the floor's height in the world
   */
  constructor(
    wall: { readonly west: number; readonly east: number; readonly z: number; readonly level: number },
    private readonly atlas: WallAtlas,
    private readonly calm: boolean,
  ) {
    this.root.name = "MediaWall";
    const { tile, gap, out, overrun, rows } = MEDIA_WALL;
    this.left = wall.west - overrun;
    this.span = wall.east - wall.west + 2 * overrun;
    // As many screens as fill a row exactly, so that one leaving at one end is one coming in at the other.
    const count = Math.round(this.span / (tile.width + gap));
    this.pitch = this.span / count;
    this.rowsY = wallRows().map((y) => wall.level + y);
    const z = wall.z + out;
    this.plane = z;

    // The wall's black behind the screens, the band's whole width, and a line of the one colour under it.
    const backGeometry = new PlaneGeometry(wall.east - wall.west, MEDIA_WALL.top - MEDIA_WALL.bottom + 0.08);
    const backMaterial = new MeshBasicMaterial({ color: new Color(0x050505), toneMapped: false });
    const back = new Mesh(backGeometry, backMaterial);
    back.name = "MediaWall:back";
    back.position.set((wall.west + wall.east) / 2, wall.level + (MEDIA_WALL.top + MEDIA_WALL.bottom) / 2, z - 0.006);
    const lineGeometry = new PlaneGeometry(wall.east - wall.west, 0.014);
    const lineMaterial = new MeshBasicMaterial({ color: new Color(INK.signal), toneMapped: false });
    const line = new Mesh(lineGeometry, lineMaterial);
    line.name = "MediaWall:line";
    line.position.set((wall.west + wall.east) / 2, wall.level + MEDIA_WALL.bottom - 0.07, z - 0.004);
    for (const mesh of [back, line]) {
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
    }
    this.owned.push(backGeometry, backMaterial, lineGeometry, lineMaterial);

    // The screens: one mesh, each screen reading its own cell of the atlas.
    for (let row = 0; row < rows; row += 1) {
      for (let index = 0; index < count; index += 1) {
        this.screens.push({ row, start: index * this.pitch, film: (row * 23 + index * MEDIA_WALL.stride) % atlas.films, phase: ((index * 5 + row * 3) % 7) / 7 });
      }
    }
    const geometry = new PlaneGeometry(tile.width, tile.height);
    this.cells = new InstancedBufferAttribute(new Float32Array(this.screens.length * 2), 2);
    geometry.setAttribute("aCell", this.cells);
    const material = new MeshBasicMaterial({ map: atlas.picture, color: new Color().setScalar(MEDIA_WALL.level), toneMapped: false });
    const size = [1 / atlas.columns, 1 / atlas.rows] as const;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uCellSize = { value: size };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aCell;\nuniform vec2 uCellSize;")
        // The cell's own corner of the atlas, a hair inside its edges so that its neighbours do not bleed in.
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = (aCell + 0.012 + vMapUv * 0.976) * uCellSize;");
    };
    material.customProgramCacheKey = () => "media-wall";
    this.mesh = new InstancedMesh(geometry, material, this.screens.length);
    this.mesh.name = "MediaWall:screens";
    // Its screens move along the wall: the box of a single screen at the origin would hide them all.
    this.mesh.frustumCulled = false;
    this.owned.push(geometry, material);
    this.place();
    this.root.add(this.mesh);
  }

  /** Where every screen is and what it shows, `time` seconds in. */
  private place(): void {
    const { columns, rows, frames, films } = this.atlas;
    const moving = !this.calm;
    this.screens.forEach((screen, index) => {
      const travel = screen.start + (moving ? MEDIA_WALL.speeds[screen.row]! * this.time : 0);
      const lap = Math.floor(travel / this.span);
      const along = travel - lap * this.span;
      this.matrix.makeTranslation(this.left + along, this.rowsY[screen.row]!, this.plane);
      this.mesh.setMatrixAt(index, this.matrix);
      const frame = moving ? Math.floor(this.time / MEDIA_WALL.frame + screen.phase * frames) : 0;
      const cell = cellOf(screen.film, lap, frame, { films, frames });
      // The atlas's first row is its top; a picture's first row of texels, its foot.
      this.cells.setXY(index, cell % columns, rows - 1 - Math.floor(cell / columns));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.cells.needsUpdate = true;
  }

  /** The screens run on; `light` is how lit the room is (the cinema dims it while a film is on). */
  update(delta: number, light = 1): void {
    this.mesh.material.color.setScalar(MEDIA_WALL.level * light);
    if (this.calm) return;
    this.time += delta;
    this.place();
  }

  /** How many screens the wall has. */
  get screenCount(): number {
    return this.screens.length;
  }

  dispose(): void {
    for (const thing of this.owned) thing.dispose();
    this.mesh.dispose();
    this.atlas.picture.dispose();
    this.root.clear();
  }
}
