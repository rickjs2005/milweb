import {
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  PerspectiveCamera,
  Plane,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from "three";

const BIAS = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const UP = new Vector3(0, 1, 0);

/**
 * Replaces a projection's near plane by `plane` (given in the camera's own space, facing away
 * from the camera), so that nothing on the camera's side of it is drawn. The x, y and w rows
 * are left alone: a point still lands on the same pixel. After Eric Lengyel, "Oblique View
 * Frustum Depth Projection and Clipping".
 */
export function clipProjection(projection: Matrix4, plane: Plane): Matrix4 {
  const e = projection.elements;
  const clip = new Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const corner = new Vector4(
    (Math.sign(clip.x) + e[8]!) / e[0]!,
    (Math.sign(clip.y) + e[9]!) / e[5]!,
    -1,
    (1 + e[10]!) / e[14]!,
  );
  clip.multiplyScalar(2 / clip.dot(corner));
  e[2] = clip.x;
  e[6] = clip.y;
  e[10] = clip.z + 1;
  e[14] = clip.w;
  return projection;
}

/**
 * Mirror pass for a horizontal surface: renders the scene from the camera's reflection
 * below the plane into a mip-mapped HDR target. A point on the plane then finds what it
 * reflects at its own projection through `matrix`; higher mips give rough surfaces their blur.
 *
 * There is one of these for the whole building: the plaza has it on the ground, and the floor
 * of a room that shines has it up there. The two are never on screen together.
 */
export class PlanarReflection {
  readonly target: WebGLRenderTarget;
  /** World position to mirror-texture UV (before the perspective divide). */
  readonly matrix = new Matrix4();

  private readonly mirror = new PerspectiveCamera();
  private antialiasingChosen = false;
  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private readonly up = new Vector3();
  private readonly plane = new Plane();

  constructor() {
    this.target = new WebGLRenderTarget(4, 4, {
      type: HalfFloatType,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: true,
      depthBuffer: true,
    });
    this.mirror.matrixAutoUpdate = true;
  }

  setSize(width: number, height: number): void {
    const w = Math.max(4, Math.round(width));
    const h = Math.max(4, Math.round(height));
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
  }

  /** Gives the picture's memory back while nobody is using the pass. */
  release(): void {
    this.setSize(4, 4);
  }

  /**
   * The luminaires are thinner than a pixel of this pass. Without multisampling they
   * rasterise as dashes and the plaza reflects broken lines. Float targets cannot be
   * multisampled on every GPU, so the sample count is whatever this one reports.
   */
  private chooseAntialiasing(renderer: WebGLRenderer): void {
    this.antialiasingChosen = true;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const supported = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array | null;
    const most = supported && supported.length > 0 ? Math.max(...supported) : 0;
    this.target.samples = Math.min(4, most);
  }

  /** Places the mirror camera for a plane at height `planeY` and works out `matrix`. */
  aimFrom(camera: Camera, planeY: number, clip: boolean): PerspectiveCamera {
    const flip = (v: Vector3) => v.setY(2 * planeY - v.y);

    camera.getWorldPosition(this.eye);
    camera.getWorldDirection(this.aim).add(this.eye);
    this.up.set(0, 1, 0).transformDirection(camera.matrixWorld);

    this.mirror.position.copy(flip(this.eye));
    this.mirror.up.copy(this.up.setY(-this.up.y));
    this.mirror.lookAt(flip(this.aim));
    this.mirror.updateMatrixWorld();
    this.mirror.projectionMatrix.copy(camera.projectionMatrix);
    // Before the near plane is tilted: the tilt only changes depth, never where a point lands.
    this.matrix.copy(BIAS).multiply(this.mirror.projectionMatrix).multiply(this.mirror.matrixWorldInverse);

    if (clip) {
      this.plane.setFromNormalAndCoplanarPoint(UP, this.eye.set(0, planeY, 0)).applyMatrix4(this.mirror.matrixWorldInverse);
      clipProjection(this.mirror.projectionMatrix, this.plane);
    }
    this.mirror.projectionMatrixInverse.copy(this.mirror.projectionMatrix).invert();
    return this.mirror;
  }

  /**
   * Draws the mirror image of a horizontal plane at `planeY`. `hidden` objects are taken out of
   * it (the reflecting surface itself). With `clip`, nothing below the plane is drawn: the
   * plaza has nothing under it, but under a floor sixty metres up there is a city.
   */
  render(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: Camera,
    hidden: readonly Object3D[],
    planeY = 0,
    clip = false,
  ): void {
    if (!this.antialiasingChosen) this.chooseAntialiasing(renderer);
    const mirror = this.aimFrom(camera, planeY, clip);

    const visibility = hidden.map((object) => object.visible);
    for (const object of hidden) object.visible = false;
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(scene, mirror);
    renderer.setRenderTarget(previous);
    hidden.forEach((object, index) => {
      object.visible = visibility[index] ?? true;
    });
  }

  dispose(): void {
    this.target.dispose();
  }
}
