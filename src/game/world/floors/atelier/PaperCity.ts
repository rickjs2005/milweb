import { BoxGeometry, BufferAttribute, BufferGeometry, Group, Mesh, PlaneGeometry, ShaderMaterial, type Material, type Texture } from "three";
import { paintedTexture } from "@/game/world/text";
import { NOISE_GLSL } from "../lab/shading";
import { paintMap, seeded } from "./drawings";
import { BENCHES, PAPER_CITY } from "./plan";
import { ATELIER_LIGHT_GLSL, paperMaterial, type AtelierUniforms } from "./shading";

/**
 * The paper city of "Pânico de Estado" on its bench (the brief: "um mapa dobrado se erguer como
 * um quarteirão de papel"): the piece's city as a folded map, and on it the blocks of the city
 * standing up out of the paper — a few already risen at rest, the whole block rising while the
 * piece is looked at, each building a little after the last.
 */

/** How far the city has risen at rest (0 to 1): a few blocks already up. */
export const CITY_REST = 0.32;

const RISE_VERTEX = /* glsl */ `
  uniform float uFloorY;
  uniform float uRise;
  attribute float aPhase;
  attribute float aBase;
  varying vec3 vHall;
  varying vec3 vNormalHall;
  varying float vShade;
  void main() {
    // Each building grows up out of the map from its foot, in its turn.
    float grow = smoothstep(aPhase, aPhase + 0.3, uRise);
    vec3 p = position;
    p.y = aBase + (p.y - aBase) * max(grow, 0.002);
    vShade = fract(aPhase * 7.3);
    vec4 world = modelMatrix * vec4(p, 1.0);
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    vNormalHall = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const RISE_FRAGMENT = /* glsl */ `
  uniform float uFloorY;
  varying vec3 vHall;
  varying vec3 vNormalHall;
  varying float vShade;
  ${NOISE_GLSL}
  ${ATELIER_LIGHT_GLSL}
  void main() {
    vec3 n = normalize(vNormalHall);
    // Paper card, the windows scored in pencil on the faces that are not roofs.
    vec3 base = vec3(0.93, 0.9, 0.84) * (0.92 + vShade * 0.08);
    vec2 face = abs(n.x) > 0.5 ? vHall.zy : vHall.xy;
    vec2 cell = abs(fract(face * vec2(18.0, 22.0)) - 0.5);
    float scored = (1.0 - step(0.5, abs(n.y))) * (1.0 - smoothstep(0.02, 0.06, min(cell.x, cell.y))) * 0.18;
    base *= 1.0 - scored;
    vec3 world = vHall + vec3(0.0, uFloorY, 0.0);
    vec3 colour = base * atelierLight(vHall, n) + base * 0.04;
    colour = airOf(colour, length(cameraPosition - world));
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class PaperCity {
  readonly root = new Group();
  readonly textures: Texture[] = [];
  private readonly materials: Material[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly rising: ShaderMaterial;
  private rise = CITY_REST;
  private target = CITY_REST;

  constructor(shared: AtelierUniforms, calm: boolean) {
    this.root.name = "Atelier:paper-city";
    const { x, z, width, depth } = PAPER_CITY;
    // On the bench of games, along the front wall: it is looked at from the room's side (-z), the blocks towards the wall.
    const top = BENCHES.concepts.height;
    // The map, unfolded on the bench.
    const map = this.texture(paintedTexture(1024, 448, (ctx, w, h) => paintMap(ctx, w, h)));
    const paper = new Mesh(this.geo(new PlaneGeometry(width, depth).rotateX(-Math.PI / 2).rotateY(Math.PI)), this.keep(paperMaterial(shared, map, { glow: 0.05 })));
    paper.position.set(x, top + 0.004, z);
    paper.name = "Atelier:city-map";
    this.root.add(paper);
    // The buildings: blocks along the map's grid, taller towards its middle.
    const random = seeded(606);
    const positions: number[] = [];
    const normals: number[] = [];
    const phases: number[] = [];
    const bases: number[] = [];
    const columns = 12;
    const rows = 4;
    for (let c = 0; c < columns; c += 1) {
      for (let r = 0; r < rows; r += 1) {
        if (random() < 0.22) continue;
        const bx = x - width / 2 + (c + 0.5) * (width / columns);
        const bz = z + depth / 2 - (r + 0.5) * (depth / rows) * 0.66;
        const middle = 1 - Math.abs(c / (columns - 1) - 0.5) * 1.4;
        const height = 0.06 + random() * 0.18 + middle * 0.22;
        const box = new BoxGeometry((width / columns) * (0.5 + random() * 0.3), height, (depth / rows) * 0.42).toNonIndexed();
        box.translate(bx, top + 0.006 + height / 2, bz);
        const phase = Math.min(0.7, (c / columns) * 0.5 + random() * 0.25);
        positions.push(...(box.getAttribute("position").array as Float32Array));
        normals.push(...(box.getAttribute("normal").array as Float32Array));
        const count = box.getAttribute("position").count;
        for (let i = 0; i < count; i += 1) {
          phases.push(phase);
          bases.push(top + 0.006);
        }
        box.dispose();
      }
    }
    const blocks = new BufferGeometry();
    blocks.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
    blocks.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
    blocks.setAttribute("aPhase", new BufferAttribute(new Float32Array(phases), 1));
    blocks.setAttribute("aBase", new BufferAttribute(new Float32Array(bases), 1));
    this.rising = this.keep(new ShaderMaterial({ uniforms: { ...shared, uRise: { value: calm ? CITY_REST : CITY_REST } }, vertexShader: RISE_VERTEX, fragmentShader: RISE_FRAGMENT }));
    const city = new Mesh(this.geo(blocks), this.rising);
    city.name = "Atelier:city-blocks";
    this.root.add(city);
  }

  /** The whole block rises (true), or settles back to the few at rest. */
  raise(on: boolean): void {
    this.target = on ? 1 : CITY_REST;
  }

  get risen(): number {
    return this.rise;
  }

  update(delta: number, calm: boolean): void {
    this.rise = calm ? this.target : this.rise + (this.target - this.rise) * (1 - Math.exp(-delta * 1.4));
    this.rising.uniforms.uRise!.value = this.rise;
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
