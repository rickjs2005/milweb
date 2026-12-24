import { AdditiveBlending, BufferAttribute, BufferGeometry, MathUtils, Points, ShaderMaterial, Vector3 } from "three";
import { skyDirection } from "./night";

const VERTEX = /* glsl */ `
attribute vec3 aColour;
attribute float aBlink; // 1 for the lamp under the belly, 0 for the two that burn steadily
uniform float uTime;
uniform float uLevel;
uniform float uPixels;
varying vec3 vColour;
void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
	gl_PointSize = uPixels * ( 1.0 + 0.25 * aBlink );
	// The lamp under the belly comes and goes softly: seen from here it is a breath, not a flash.
	float beat = mix( 1.0, smoothstep( 0.35, 1.0, sin( uTime * 4.2 ) ), aBlink );
	vColour = aColour * beat * uLevel;
}
`;

const FRAGMENT = /* glsl */ `
precision mediump float;
varying vec3 vColour;
void main() {
	gl_FragColor = vec4( vColour * smoothstep( 0.5, 0.05, length( gl_PointCoord - 0.5 ) ), 1.0 );
}
`;

/** Beyond the last tower of the district: every one of them passes in front of it. */
const DISTANCE = 1900;
const ROUTES = [
  { from: [-17, 17.5], to: [15, 20.5] },
  { from: [16, 19], to: [-15, 23] },
] as const;
const CROSSING = 62;
const WAIT = { first: [80, 150], next: [170, 320] } as const;

/**
 * An airliner a long way off, three points of light going slowly over the end of the avenue. Rare,
 * silent, without a trail; and never in the same sky as a falling star.
 */
export class Airliner {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private wait: number;
  private along = -1;
  private level = 0;

  constructor(private readonly random: () => number = Math.random) {
    this.wait = this.between(WAIT.first);
    const geometry = new BufferGeometry();
    // Metres along its course and across it: nose lamp, tail lamp, belly.
    geometry.setAttribute("position", new BufferAttribute(new Float32Array([11, 0, 0, -11, 0.6, 0, 0, -1.5, 0]), 3));
    geometry.setAttribute("aColour", new BufferAttribute(new Float32Array([0.55, 0.52, 0.46, 0.28, 0.27, 0.25, 0.5, 0.04, 0.02]), 3));
    geometry.setAttribute("aBlink", new BufferAttribute(new Float32Array([0, 0, 1]), 1));
    this.points = new Points(
      geometry,
      new ShaderMaterial({
        name: "airliner",
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: { uTime: { value: 0 }, uLevel: { value: 0 }, uPixels: { value: 2.5 } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.points.name = "Airliner";
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  private between([least, most]: readonly [number, number]): number {
    return least + (most - least) * this.random();
  }

  get flying(): boolean {
    return this.along >= 0;
  }

  /** Takes it out of the sky at once, and the next one is a long wait away. */
  clear(): void {
    this.along = -1;
    this.level = 0;
    this.points.visible = false;
    this.wait = this.between(WAIT.next);
  }

  /**
   * One frame. `welcome` is false while a falling star may be about to go by: none sets out then,
   * and one that is on its way goes out into the haze.
   */
  update(delta: number, welcome: boolean, pixels: number): void {
    if (this.along < 0) {
      this.wait -= delta;
      if (this.wait > 0 || !welcome) return;
      const route = ROUTES[Math.floor(this.random() * ROUTES.length) % ROUTES.length]!;
      const lift = (this.random() - 0.5) * 3;
      skyDirection(route.from[0], route.from[1] + lift, this.from).multiplyScalar(DISTANCE);
      skyDirection(route.to[0], route.to[1] + lift, this.to).multiplyScalar(DISTANCE);
      this.along = 0;
      this.points.lookAt(0, 0, 0);
      this.points.visible = true;
    }
    this.along += delta / CROSSING;
    const edges = Math.min(1, this.along * 12, (1 - this.along) * 12);
    this.level = MathUtils.damp(this.level, welcome ? 1 : 0, 2.2, delta);
    if (this.along >= 1 || (!welcome && this.level < 0.02)) {
      this.clear();
      return;
    }
    this.points.position.lerpVectors(this.from, this.to, this.along);
    this.points.rotation.set(0, this.to.x > this.from.x ? 0 : Math.PI, 0);
    const uniforms = this.points.material.uniforms;
    uniforms.uTime!.value += delta;
    uniforms.uLevel!.value = Math.max(0, edges) * this.level;
    uniforms.uPixels!.value = Math.max(1.6, pixels / 420);
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
