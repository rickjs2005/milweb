import { Color, Mesh, PlaneGeometry, ShaderMaterial, type Texture } from "three";

/** A part of a picture, as a texture reads it: its lower left corner, and its size. */
export interface Part {
  readonly u: number;
  readonly v: number;
  readonly w: number;
  readonly h: number;
}
const WHOLE: Part = { u: 0, v: 0, w: 1, h: 1 };

/** A picture for the panel: which, what part of it, its own shape (width over height), and whether it fills the panel or stands whole in it. */
export interface Picture {
  readonly map: Texture;
  readonly shape: number;
  readonly part?: Part;
  readonly whole?: boolean;
}

/** How the picture lies on a panel of this shape: how much of the panel's width and height it is stretched over, and where its top is. Never out of its own proportions. */
export function lay(shape: number, panel: number, whole: boolean): { x: number; y: number } {
  const wider = shape / panel;
  // Filling: the part of the picture the panel shows (from its top, as a page is). Whole: how much of the panel it takes.
  return whole ? { x: Math.max(1, 1 / wider), y: Math.max(1, wider) } : { x: Math.min(1, 1 / wider), y: Math.min(1, wider) };
}

const VERTEX = "varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const FRAGMENT = `
  uniform sampler2D uA; uniform sampler2D uB;
  uniform vec4 uPartA; uniform vec4 uPartB;
  uniform vec4 uLayA; uniform vec4 uLayB;
  uniform float uMix; uniform float uSplit; uniform float uLevel; uniform float uDeep; uniform vec3 uTint; uniform vec3 uLine;
  varying vec2 vAt;
  vec3 read(sampler2D map, vec4 part, vec4 lay, vec2 at) {
    vec2 p = vec2((at.x - 0.5) * lay.x + 0.5, 1.0 - (1.0 - at.y) * lay.y + lay.w);
    float inside = step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0);
    return texture2D(map, part.xy + clamp(p, 0.001, 0.999) * part.zw).rgb * inside * lay.z;
  }
  void main() {
    vec3 a = read(uA, uPartA, uLayA, vAt);
    vec3 b = read(uB, uPartB, uLayB, vAt);
    float over = uSplit >= 0.0 ? step(uSplit, vAt.x) : uMix;
    vec3 c = mix(a, b, over);
    c = mix(c, c * uTint * (0.35 + 0.65 * vAt.y), uDeep);
    float line = uSplit > 0.004 && uSplit < 0.996 ? 1.0 - smoothstep(0.0011, 0.0026, abs(vAt.x - uSplit)) : 0.0;
    gl_FragColor = vec4(mix(c * uLevel, uLine, line), 1.0);
    #include <colorspace_fragment>
  }`;

/**
 * The stage's panel: one picture at a time, the next coming over it; or two at once, on either side of a line
 * the visitor moves. A picture is asked for by whoever wants it up; what comes late is not put.
 */
export class StagePanel {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly shape: number;
  private now: Picture | null = null;
  private mix = 1;

  constructor(width: number, height: number, blank: Texture) {
    this.shape = width / height;
    this.mesh = new Mesh(
      new PlaneGeometry(width, height),
      new ShaderMaterial({
        uniforms: {
          uA: { value: blank }, uB: { value: blank },
          uPartA: { value: [0, 0, 1, 1] }, uPartB: { value: [0, 0, 1, 1] },
          uLayA: { value: [1, 1, 0, 0] }, uLayB: { value: [1, 1, 0, 0] },
          uMix: { value: 0 }, uSplit: { value: -1 }, uLevel: { value: 0.94 }, uDeep: { value: 0 },
          uTint: { value: new Color(0.1, 0.5, 0.62) }, uLine: { value: new Color("#ff4f00").multiplyScalar(1.6) },
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        toneMapped: false,
      }),
    );
    this.mesh.name = "Stage:panel";
  }

  /** What is up, or on its way up: tests and tools read it. */
  get showing(): Texture | null {
    return this.now?.map ?? null;
  }

  private set(side: "A" | "B", picture: Picture): void {
    const { uniforms } = this.mesh.material;
    const { u, v, w, h } = picture.part ?? WHOLE;
    const { x, y } = lay(picture.shape, this.shape, picture.whole ?? false);
    uniforms[`u${side}`]!.value = picture.map;
    uniforms[`uPart${side}`]!.value = [u, v, w, h];
    // A picture that stands whole is in the middle of the panel; one that fills it hangs from its top.
    uniforms[`uLay${side}`]!.value = [x, y, 1, picture.whole ? (y - 1) / 2 : 0];
  }

  /** Puts a picture up, over the one there; at once, for a control that is being dragged. */
  put(picture: Picture, at_once = false): void {
    const { uniforms } = this.mesh.material;
    uniforms.uSplit!.value = -1;
    if (this.now && !at_once) {
      this.set("A", this.now);
      this.mix = 0;
    } else {
      this.set("A", picture);
      this.mix = 1;
    }
    this.set("B", picture);
    uniforms.uMix!.value = this.mix;
    this.now = picture;
  }

  /** Between two pictures, by how far a control is from the one to the other (0 to 1), and not by time. */
  between(first: Picture, second: Picture, how: number): void {
    this.set("A", first);
    this.set("B", second);
    this.mesh.material.uniforms.uSplit!.value = -1;
    this.mesh.material.uniforms.uMix!.value = how;
    this.now = how > 0.5 ? second : first;
    this.mix = 1;
  }

  /** Two pictures at once, `split` across (0 is all of the second, 1 all of the first). */
  compare(first: Picture, second: Picture, split: number): void {
    this.set("A", first);
    this.set("B", second);
    this.mesh.material.uniforms.uSplit!.value = split;
    this.now = split > 0.5 ? first : second;
    this.mix = 1;
  }

  /** How far under water it is (0 to 1): the picture goes dark and blue from its foot. */
  sink(deep: number): void {
    this.mesh.material.uniforms.uDeep!.value = deep;
  }

  /** How bright it is: a picture steps back when what stands before it is what is looked at. */
  dim(how: number): void {
    this.mesh.material.uniforms.uLevel!.value = 0.94 * (1 - how);
  }

  update(delta: number, still: boolean): void {
    if (this.mix >= 1) return;
    this.mix = still ? 1 : Math.min(1, this.mix + delta * 3.4);
    this.mesh.material.uniforms.uMix!.value = this.mix * this.mix * (3 - 2 * this.mix);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Where a frame is on its sheet. */
export function cellPart(columns: number, rows: number, frame: number): Part {
  const [w, h] = [1 / columns, 1 / rows];
  return { u: (frame % columns) * w + w * 0.004, v: 1 - (Math.floor(frame / columns) + 1) * h + h * 0.004, w: w * 0.992, h: h * 0.992 };
}

/** Which of `frames` a control from 0 to 1 is at. */
export const frameAt = (progress: number, frames: number): number => Math.round(Math.min(1, Math.max(0, progress)) * (frames - 1));
