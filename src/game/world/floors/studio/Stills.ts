import { DoubleSide, HalfFloatType, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace, WebGLRenderTarget, type Object3D, type Texture, type WebGLRenderer } from "three";
import type { SeatView } from "@/game/camera/seatView";

/**
 * Pictures taken of the set through its own camera: one frame each, of the scene as it stands, with the
 * light and the tone the visitor sees it in. A picture is drawn once and kept as a plain texture — on the
 * big screen it costs what a photograph does — and let go when the scene is over.
 */

/** A drawing buffer's worth of the big screen: sharp from the desk, and no more. */
export const STILL = { width: 1280, height: 720 } as const;

/** Takes the light of a scene to what a screen can show, as the renderer does for the visitor's own view (ACES, at its exposure). */
const DEVELOP = {
  vertex: "varying vec2 vPhoto; void main() { vPhoto = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragment: `
    uniform sampler2D tPhoto;
    varying vec2 vPhoto;
    #include <tonemapping_pars_fragment>
    void main() { gl_FragColor = vec4(ACESFilmicToneMapping(texture2D(tPhoto, vPhoto).rgb), 1.0); }`,
} as const;

export class Stills<Name extends string> {
  private readonly kept = new Map<Name, WebGLRenderTarget>();
  private readonly lens = new PerspectiveCamera(40, STILL.width / STILL.height, 0.1, 60);
  private bath: { scene: Scene; camera: OrthographicCamera; quad: Mesh<PlaneGeometry, ShaderMaterial> } | null = null;

  /** How many are kept: tests and tools read it. */
  get count(): number {
    return this.kept.size;
  }

  picture(name: Name): Texture | null {
    return this.kept.get(name)?.texture ?? null;
  }

  /**
   * Takes them, all of the same instant: nothing moves between one and the next. `hidden` is what is
   * left out of the picture (the screen they are to be shown on). In the room, unseen: it draws to its own ground.
   * @returns false when the device would not: whatever was taken is let go
   */
  take(gl: WebGLRenderer, scene: Scene, shots: readonly { readonly name: Name; readonly view: SeatView; readonly width?: number; readonly height?: number }[], hidden: readonly Object3D[]): boolean {
    const target = gl.getRenderTarget();
    const shown = hidden.filter((thing) => thing.visible);
    let negative: WebGLRenderTarget | null = null;
    try {
      if (gl.getContext().isContextLost()) return false;
      for (const thing of shown) thing.visible = false;
      for (const { name, view, width = STILL.width, height = STILL.height } of shots) {
        if (!negative || negative.width !== width || negative.height !== height) {
          negative?.dispose();
          negative = new WebGLRenderTarget(width, height, { type: HalfFloatType, samples: 4 });
        }
        const { lens } = this;
        lens.fov = view.fov;
        lens.aspect = width / height;
        lens.position.fromArray(view.position);
        lens.lookAt(...view.target);
        lens.updateProjectionMatrix();
        lens.updateMatrixWorld();
        gl.setRenderTarget(negative);
        gl.clear();
        gl.render(scene, lens);

        const print = new WebGLRenderTarget(width, height, { depthBuffer: false });
        print.texture.colorSpace = SRGBColorSpace;
        this.kept.get(name)?.dispose();
        this.kept.set(name, print);
        this.develop(gl, negative.texture, print);
        if (this.blank(gl, print)) throw new Error("the picture came out blank");
      }
      return true;
    } catch (error) {
      console.warn("[hq] the set could not be photographed:", error);
      this.clear();
      return false;
    } finally {
      for (const thing of shown) thing.visible = true;
      negative?.dispose();
      gl.setRenderTarget(target);
    }
  }

  private develop(gl: WebGLRenderer, negative: Texture, print: WebGLRenderTarget): void {
    if (!this.bath) {
      const quad = new Mesh(
        new PlaneGeometry(2, 2),
        new ShaderMaterial({ uniforms: { tPhoto: { value: null } }, vertexShader: DEVELOP.vertex, fragmentShader: DEVELOP.fragment, depthTest: false, depthWrite: false, toneMapped: false, side: DoubleSide }),
      );
      quad.frustumCulled = false;
      const scene = new Scene();
      scene.add(quad);
      this.bath = { scene, camera: new OrthographicCamera(-1, 1, 1, -1, 0, 1), quad };
    }
    this.bath.quad.material.uniforms.tPhoto!.value = negative;
    gl.setRenderTarget(print);
    gl.render(this.bath.scene, this.bath.camera);
  }

  /** A device that cannot draw to the ground asked for gives back nothing at all, and says nothing: a patch of the middle tells. */
  private blank(gl: WebGLRenderer, print: WebGLRenderTarget): boolean {
    const side = 16;
    const read = new Uint8Array(side * side * 4);
    gl.readRenderTargetPixels(print, Math.floor((print.width - side) / 2), Math.floor((print.height - side) / 2), side, side, read);
    for (let index = 0; index < read.length; index += 4) if (read[index]! + read[index + 1]! + read[index + 2]! > 6) return false;
    return true;
  }

  /** Lets go of one of them. */
  drop(name: Name): void {
    this.kept.get(name)?.dispose();
    this.kept.delete(name);
  }

  clear(): void {
    for (const print of this.kept.values()) print.dispose();
    this.kept.clear();
  }

  dispose(): void {
    this.clear();
    this.bath?.quad.geometry.dispose();
    this.bath?.quad.material.dispose();
    this.bath = null;
  }
}
