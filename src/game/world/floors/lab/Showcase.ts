import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  InstancedMesh,
  LinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
  type Camera,
  type Material,
  type Texture,
  type Vector3,
  type WebGLRenderer,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { QualityTier } from "@/game/quality/profiles";
import { body, heading, INK, label, paintedTexture, repaint, track, wrap, type Fonts } from "@/game/world/text";
import { BLACK_HOLE_FRAGMENT, BLACK_HOLE_VIEW } from "./blackHole";
import { COVER_IMAGES, DRAWN, paintCover, paintHero, paintMissing } from "./covers";
import { BENCH_FRONT, BENCH_SLOPE, conduit, copperRun, GALLERY, HOLE_PIECE, THUMB, thumbCorners, WORKSHOP } from "./plan";
import { LAB_COLOURS, litMaterial, type HallUniforms } from "./shading";

/**
 * The gallery of the experiments, as it stands on the workshop's front (19 Dec 2026). Rick's
 * note on the six terminals it replaces: "monitores pequenos, pouco destaque" — and his picture
 * of what he wanted: one long panel in a thin frame of graphite between fins of copper, an
 * experiment on it whole (its number, its name, what it does, what it was made with, and a
 * picture of it that is the work itself), and a bench under it with the six in small, the
 * chosen one underlined in copper. One line of copper in the floor joins the bench to the pit,
 * from under the black hole's picture: it is the one experiment made at the pit, and the only one
 * whose choice sends a pulse down the line (plan.ts, HOLE_PIECE). The other five are shown here
 * and go nowhere.
 *
 * What is on the panel (since 20 Dec 2026): a short name, one line, what is done with the
 * experiment — the words of the interface that takes the panel over when it is looked at
 * (components/interface/play/ShowcasePanel), painted here so that the hall shows the same thing
 * from across it — and a picture made for it (covers.ts); for the black hole, Rick's ray tracer
 * itself (blackHole.ts), running small and slowly while it is the one chosen — one moving
 * picture at a time, none when the panel is not seen. While the panel is looked at its painting
 * gives way to the interface laid on it (`inspect`): one copy of the words, never two.
 */

/** What the panel says of an experiment, in the visitor's language. */
export interface ShowcasePiece {
  readonly slug: string;
  /** The small line over its name: which experiment of how many. */
  readonly label: string;
  /** Its name as the panel writes it, and a second line of it in italics where it has one (the film's). */
  readonly title: string;
  readonly subtitle?: string;
  /** What is done with it, in a line. */
  readonly line: string;
  /** What its main button says, and the one that tells how it was made. */
  readonly action: string;
  readonly how: string;
  /** The catalogue's own capture of it: shown only for a piece that has no picture made for it. */
  readonly image: string | null;
}

/** The pixels of the panel's painting, and of one small picture with its number under it. */
const PANEL = { width: 2048, height: 688 } as const;
const SLOT = (() => {
  const width = 360;
  return { width, picture: Math.round((width * GALLERY.thumb.height) / GALLERY.thumb.width), height: Math.round((width * THUMB.tall) / GALLERY.thumb.width) } as const;
})();

/** The ground of the panel where nothing is painted. */
const GROUND = "#0a0908";

/** How long a change of experiment takes on the panel, and the pulse down the copper (seconds). */
const CHANGE = 0.3;
const PULSE = 1.1;

/**
 * The moving picture of the black hole, by quality: its pixels, its steps of light, and in how
 * many bands it is drawn — one band a frame, so a picture takes that many frames and no frame
 * pays for a whole one (drawn whole every other frame, it cost four frames a second on High,
 * measured by the lifts on an Intel UHD: 55.5 against 59.5 with a still picture chosen).
 */
const LIVE: Readonly<Record<QualityTier, { width: number; height: number; steps: number; bands: number } | null>> = {
  low: null,
  medium: { width: 336, height: 176, steps: 150, bands: 3 },
  high: { width: 480, height: 252, steps: 210, bands: 4 },
};
/** Further from the panel than this (metres), it is a speck across the hall: its capture stands for it, and nothing is traced. */
const LIVE_REACH = 15;

const two = (value: number) => String(value).padStart(2, "0");

/** How far forward of its middle the panel is at `dx` from it: bowed a little towards whoever reads it. */
function bow(dx: number): number {
  const t = dx / (GALLERY.width / 2);
  return GALLERY.bow * t * t;
}

/** The part of a picture (w × h) to draw so that `focus` of it covers a frame of the given shape. */
function crop(w: number, h: number, focus: readonly [number, number, number, number], shape: number): [number, number, number, number] {
  let x = focus[0] * w;
  let y = focus[1] * h;
  let cw = (focus[2] - focus[0]) * w;
  let ch = (focus[3] - focus[1]) * h;
  if (cw / ch > shape) {
    const keep = ch * shape;
    x += (cw - keep) / 2;
    cw = keep;
  } else {
    const keep = cw / shape;
    y += (ch - keep) / 2;
    ch = keep;
  }
  return [x, y, cw, ch];
}

export class Showcase {
  readonly root = new Group();
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: Material[] = [];
  private readonly textures: Texture[] = [];
  private readonly images: (HTMLImageElement | null)[];
  /** The pictures that were asked for and did not come: a plate says so in their place. */
  private readonly missing = new Set<number>();
  private readonly from: CanvasTexture;
  private readonly to: CanvasTexture;
  private readonly atlas: CanvasTexture;
  private readonly panel: ShaderMaterial;
  private readonly thumbs: ShaderMaterial;
  private readonly pulse: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly liveScene = new Scene();
  private readonly liveCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly liveMaterial: ShaderMaterial;
  /** Two pictures: the one shown, and the one being drawn band by band; they change places when it is whole. */
  private liveTargets: WebGLRenderTarget[] = [];
  private liveBack = 0;
  private liveBand = 0;
  private liveClock = 0;
  private liveNear = false;
  private live: (typeof LIVE)[QualityTier] = LIVE.medium;
  private liveDrawn = false;
  /** Whether the black hole's picture is held as it is (see `hush`). */
  private held = false;
  /** The interface covers the whole screen (a narrow one): nothing of the panel is seen. */
  private covered = false;
  /** Which experiments' pictures are the panel's own to show while the interface is laid on it. */
  private readonly keeps: boolean[];
  private frames = 0;
  private selected: number;
  private shown: number;
  private mix = 1;
  /** The pulse down the copper: where it is on its way (0..1) and which way; -1 when there is none. */
  private travel = -1;
  private backwards = false;
  private readonly path: { x: number; z: number }[] = conduit();
  private gone = false;

  constructor(
    shared: HallUniforms,
    private readonly floorY: number,
    private readonly fonts: Fonts,
    private readonly pieces: readonly ShowcasePiece[],
    first: number,
    private readonly calm: boolean,
  ) {
    this.root.name = "Lab:gallery";
    this.selected = MathUtils.clamp(first, 0, Math.max(0, pieces.length - 1));
    this.shown = this.selected;
    this.keeps = pieces.map((piece) => piece.slug === HOLE_PIECE);
    this.images = pieces.map(() => null);

    // The panel: two paintings (what it showed, what it shows) and the change between them.
    this.from = paintedTexture(PANEL.width, PANEL.height, (ctx, w, h) => this.paintPanel(ctx, w, h, this.selected));
    this.to = paintedTexture(PANEL.width, PANEL.height, (ctx, w, h) => this.paintPanel(ctx, w, h, this.selected));
    this.atlas = paintedTexture(SLOT.width * Math.max(1, pieces.length), SLOT.height, (ctx) => this.paintAtlas(ctx));
    this.textures.push(this.from, this.to, this.atlas);

    this.liveMaterial = new ShaderMaterial({
      uniforms: { uRes: { value: [1, 1] }, uTime: { value: 0 }, uCamPos: { value: [0, 0, 1] }, uRoll: { value: 0 }, uFov: { value: 1 }, uSteps: { value: 100 } },
      vertexShader: /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: BLACK_HOLE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this.materials.push(this.liveMaterial);
    const quad = this.geo(new PlaneGeometry(2, 2));
    const liveMesh = new Mesh(quad, this.liveMaterial);
    liveMesh.frustumCulled = false;
    this.liveScene.add(liveMesh);

    this.panel = new ShaderMaterial({
      uniforms: {
        uFrom: { value: this.from },
        uTo: { value: this.to },
        uLive: { value: null as Texture | null },
        uLiveOn: { value: 0 },
        uLiveWas: { value: 0 },
        uBlank: { value: 0 },
        uKeep: { value: 0 },
        uMix: { value: 1 },
        uWords: { value: GALLERY.words },
        uDim: { value: 1 },
        uTime: shared.uTime,
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uFrom;
        uniform sampler2D uTo;
        uniform sampler2D uLive;
        uniform float uLiveOn;
        uniform float uLiveWas;
        uniform float uBlank;
        uniform float uKeep;
        uniform float uMix;
        uniform float uWords;
        uniform float uDim;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          // The moving picture has the part of the panel that is not words, and melts into them.
          float inPicture = smoothstep(uWords - 0.02, uWords + 0.17, vUv.x);
          vec2 at = vec2((vUv.x - uWords) / (1.0 - uWords), vUv.y);
          vec3 moving = pow(texture2D(uLive, clamp(at, 0.0, 1.0)).rgb, vec3(2.2));
          vec3 was = mix(texture2D(uFrom, vUv).rgb, moving, inPicture * uLiveWas);
          vec3 now = mix(texture2D(uTo, vUv).rgb, moving, inPicture * uLiveOn);
          // The change crosses the panel from the words to the picture, a line of light at its front.
          float front = uMix * 1.24 - 0.12;
          float old = smoothstep(front - 0.1, front, vUv.x);
          vec3 colour = mix(now, was, old);
          float line = exp(-pow((vUv.x - front) * 60.0, 2.0)) * step(0.001, uMix) * step(uMix, 0.999);
          colour += vec3(1.0, 0.45, 0.12) * line * 0.55 * (1.0 - uBlank);
          // Looked at, the interface is laid on the panel: its painting gives way to the bare
          // ground the interface is drawn on. The picture of an experiment that is the panel's
          // own to show (the black hole: its capture, and the ray tracer over it) stays.
          colour = mix(colour, mix(vec3(0.0008, 0.0007, 0.0006), colour, inPicture * uKeep), uBlank);
          // A screen: a hair darker towards its edges, and nothing else done to its colours.
          vec2 q = vUv - 0.5;
          colour *= 1.0 - dot(q, q) * 0.22;
          // Turned down while a black hole is made at the pit: the light is the disc's then.
          gl_FragColor = vec4(colour * uDim, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.materials.push(this.panel);
    const face = this.geo(new PlaneGeometry(GALLERY.width, GALLERY.height, 40, 1));
    const facePositions = face.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < facePositions.count; i += 1) facePositions.setZ(i, bow(facePositions.getX(i)));
    const panelMesh = new Mesh(face, this.panel);
    panelMesh.position.set(GALLERY.x, floorY + GALLERY.bottom + GALLERY.height / 2, GALLERY.z);
    panelMesh.name = "Gallery:panel";
    // The black hole is drawn again just before the panel is: only while the panel is in the picture.
    panelMesh.onBeforeRender = (renderer, _scene, camera) => this.drawLive(renderer as WebGLRenderer, camera, panelMesh.position);
    this.root.add(panelMesh);

    this.addFrame(shared);
    this.addBench(shared);

    // The six small pictures on the bench, tilted to whoever comes: one mesh, the chosen one lit.
    this.thumbs = new ShaderMaterial({
      uniforms: { uAtlas: { value: this.atlas }, uChosen: { value: this.selected }, uTime: shared.uTime },
      vertexShader: /* glsl */ `
        attribute float slot;
        attribute vec2 inside;
        varying vec2 vUv;
        varying vec2 vInside;
        varying float vSlot;
        void main() {
          vUv = uv;
          vInside = inside;
          vSlot = slot;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uAtlas;
        uniform float uChosen;
        varying vec2 vUv;
        varying vec2 vInside;
        varying float vSlot;
        // Where the picture starts, up the slot: its number is under it.
        const float PICTURE_FROM = ${(1 - SLOT.picture / SLOT.height).toFixed(4)};
        void main() {
          float on = 1.0 - smoothstep(0.0, 0.6, abs(vSlot - uChosen));
          vec3 colour = texture2D(uAtlas, vUv).rgb * mix(0.66, 1.0, on);
          // The chosen one: a line of the house's orange under its number, as wide as it is, and
          // a thin frame of it round its picture.
          float under = step(vInside.y, 0.04) * step(0.03, vInside.x) * step(vInside.x, 0.97);
          float py = (vInside.y - PICTURE_FROM) / (1.0 - PICTURE_FROM);
          float inside = step(0.0, py);
          float edge = max(max(step(vInside.x, 0.012), step(0.988, vInside.x)), max(step(py, 0.022), step(0.978, py))) * inside;
          colour = mix(colour, vec3(1.0, 0.31, 0.0), max(under, edge) * on);
          gl_FragColor = vec4(colour, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.materials.push(this.thumbs);
    this.addThumbs();

    // The copper in the floor, bench to pit, and the pulse that runs it.
    this.addCopper();
    const pulseMaterial = new ShaderMaterial({
      uniforms: { uStrength: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uStrength;
        varying vec2 vUv;
        void main() {
          vec2 q = (vUv - 0.5) * vec2(2.0, 2.0);
          float glow = exp(-q.x * q.x * 5.0) * exp(-q.y * q.y * 14.0);
          gl_FragColor = vec4(vec3(1.0, 0.46, 0.12) * glow * uStrength * 2.2, 1.0);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.materials.push(pulseMaterial);
    this.pulse = new Mesh(this.geo(new PlaneGeometry(1.5, 0.5)), pulseMaterial);
    this.pulse.rotation.order = "YXZ";
    this.pulse.visible = false;
    this.pulse.renderOrder = 3;
    this.pulse.name = "Gallery:pulse";
    this.root.add(this.pulse);

    // What the painters draw from (covers.ts) — or, for a piece that has no picture made for it,
    // the catalogue's capture: small files, asked for at once; each is painted in as it comes.
    pieces.forEach((piece, index) => {
      const source = COVER_IMAGES[piece.slug] ?? (DRAWN.has(piece.slug) ? null : piece.image);
      if (!source || typeof Image === "undefined") return;
      const image = new Image();
      image.decoding = "async";
      const arrived = () => {
        repaint(this.atlas, (ctx) => this.paintAtlas(ctx));
        // Late for what the panel shows now: painted in. Late for anything else: it waits its turn.
        if (index === this.selected) repaint(this.to, (ctx, w, h) => this.paintPanel(ctx, w, h, index));
        if (index === this.shown && this.mix < 1) repaint(this.from, (ctx, w, h) => this.paintPanel(ctx, w, h, index));
      };
      image.onload = () => {
        if (this.gone) return;
        this.images[index] = image;
        arrived();
      };
      image.onerror = () => {
        if (this.gone) return;
        this.missing.add(index);
        arrived();
      };
      image.src = source;
    });
  }

  /** The experiment the panel shows (its place in the Lab's list). */
  get chosen(): number {
    return this.selected;
  }

  /**
   * Shows another experiment: the panel changes to it and its small picture lights. The black
   * hole — made at the pit — also sends a pulse down the copper: to the pit when it was chosen
   * here, back when the visitor was brought here from somewhere else; any other experiment stops
   * a pulse that is on its way. `quiet` is for the first choice of a visit: nothing is seen to change.
   */
  select(index: number, from: "bench" | "core" = "bench", quiet = false): void {
    if (index < 0 || index >= this.pieces.length) return;
    if (index !== this.selected) {
      // What the panel was showing becomes what it changes from; a change under way is cut short there.
      repaint(this.from, (ctx, w, h) => this.paintPanel(ctx, w, h, this.selected));
      this.panel.uniforms.uLiveWas!.value = this.panel.uniforms.uLiveOn!.value;
      this.shown = this.selected;
      this.selected = index;
      repaint(this.to, (ctx, w, h) => this.paintPanel(ctx, w, h, index));
      this.mix = quiet || this.calm ? 1 : 0;
      this.panel.uniforms.uLiveOn!.value = 0;
    }
    if (quiet || this.calm) return;
    const run = copperRun(this.pieces[index]!.slug, from);
    if (run === null) {
      this.travel = -1;
      this.pulse.visible = false;
      return;
    }
    this.backwards = run === "to-bench";
    this.travel = 0;
  }

  /** One frame. */
  update(delta: number): void {
    this.frames += 1;
    if (this.mix < 1) this.mix = Math.min(1, this.mix + delta / CHANGE);
    this.panel.uniforms.uMix!.value = MathUtils.smootherstep(this.mix, 0, 1);
    if (this.mix >= 1) this.panel.uniforms.uLiveWas!.value = 0;
    const chosen = this.thumbs.uniforms.uChosen!;
    chosen.value = this.calm ? this.selected : MathUtils.damp(chosen.value as number, this.selected, 11, delta);
    // The black hole moves once it has been drawn: until then its capture is what is seen.
    const moving = this.movingNow && this.liveDrawn ? 1 : 0;
    const liveOn = this.panel.uniforms.uLiveOn!;
    liveOn.value = MathUtils.damp(liveOn.value as number, moving, 5, delta);
    this.panel.uniforms.uKeep!.value = this.keeps[this.selected] ? 1 : 0;
    if (!this.calm && !this.held) this.liveClock += delta;

    if (this.travel >= 0) {
      this.travel += delta / PULSE;
      if (this.travel >= 1) {
        this.travel = -1;
        this.pulse.visible = false;
      } else this.placePulse(this.backwards ? 1 - this.travel : this.travel);
    }
  }

  /**
   * The panel goes quiet (0 to 1) while a black hole is made at the pit: it is turned down, and
   * its own black hole stops being traced — the picture it has stays — until it is let go again.
   */
  hush(amount: number): void {
    const k = Math.min(1, Math.max(0, amount));
    this.panel.uniforms.uDim!.value = 1 - 0.8 * k;
    this.held = k > 0.05;
  }

  /**
   * The panel is looked at (0 to 1): the interface is laid on it, and its painting gives way to
   * the ground the interface is drawn on — the black hole's moving picture, the panel's own, stays.
   */
  inspect(amount: number, covered = false): void {
    this.panel.uniforms.uBlank!.value = Math.min(1, Math.max(0, amount));
    this.covered = covered;
  }

  setTier(tier: QualityTier): void {
    const next = LIVE[tier];
    if (next === this.live) return;
    this.live = next;
    this.dropLive();
  }

  /** Lets go of the black hole's pictures: the next one is begun again. */
  private dropLive(): void {
    for (const target of this.liveTargets) target.dispose();
    this.liveTargets = [];
    this.liveBand = 0;
    this.liveDrawn = false;
    this.panel.uniforms.uLive!.value = null;
  }

  dispose(): void {
    this.gone = true;
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    for (const texture of this.textures) texture.dispose();
    for (const target of this.liveTargets) target.dispose();
    this.liveTargets = [];
    this.root.clear();
  }

  /** Whether the panel's picture is the black hole's ray tracer at work: it is the one chosen, this computer is given it, and somebody is near enough to see it move. */
  private get movingNow(): boolean {
    return this.live !== null && this.liveNear && !this.covered && this.pieces[this.selected]?.slug === "buraco-negro";
  }

  /**
   * Draws a band of the black hole's next picture: called as the panel is about to be drawn, so
   * never when the panel is out of sight, and not when it is too far to be seen moving. A picture
   * is of one moment, however many frames its bands take; whole, it changes places with the one
   * shown.
   */
  private drawLive(renderer: WebGLRenderer, camera: Camera, panel: Vector3): void {
    const eye = camera.matrixWorld.elements;
    const near = Math.hypot(eye[12]! - panel.x, eye[13]! - panel.y, eye[14]! - panel.z) < LIVE_REACH;
    if (near !== this.liveNear) {
      this.liveNear = near;
      // Come back to, it begins a picture of now: the capture stays until that one is whole.
      if (near && !this.calm) {
        this.liveBand = 0;
        this.liveDrawn = false;
      }
    }
    const live = this.live;
    if (!live || !this.movingNow) return;
    if (this.liveDrawn && (this.calm || this.held)) return;
    if (this.liveTargets.length === 0) {
      for (let i = 0; i < 2; i += 1) {
        const target = new WebGLRenderTarget(live.width, live.height, { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
        target.texture.colorSpace = NoColorSpace;
        target.scissorTest = true;
        this.liveTargets.push(target);
      }
      this.liveBack = 0;
      this.liveBand = 0;
    }
    const u = this.liveMaterial.uniforms;
    if (this.liveBand === 0) {
      const time = this.liveClock;
      const azimuth = ((BLACK_HOLE_VIEW.azimuth + time * BLACK_HOLE_VIEW.turn) * Math.PI) / 180;
      const tilt = (BLACK_HOLE_VIEW.tilt * Math.PI) / 180;
      const d = BLACK_HOLE_VIEW.distance;
      u.uTime!.value = time;
      u.uCamPos!.value = [d * Math.cos(tilt) * Math.cos(azimuth), d * Math.sin(tilt), d * Math.cos(tilt) * Math.sin(azimuth)];
      u.uRoll!.value = (BLACK_HOLE_VIEW.roll * Math.PI) / 180;
      u.uFov!.value = (BLACK_HOLE_VIEW.fov * Math.PI) / 180;
      u.uRes!.value = [live.width, live.height];
      u.uSteps!.value = live.steps;
    }
    const back = this.liveTargets[this.liveBack]!;
    const from = Math.round((this.liveBand * live.height) / live.bands);
    const to = Math.round(((this.liveBand + 1) * live.height) / live.bands);
    back.scissor.set(0, from, live.width, to - from);
    const before = renderer.getRenderTarget();
    const xr = renderer.xr.enabled;
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(back);
    renderer.render(this.liveScene, this.liveCamera);
    renderer.setRenderTarget(before);
    renderer.xr.enabled = xr;
    renderer.shadowMap.autoUpdate = shadows;
    this.liveBand += 1;
    if (this.liveBand < live.bands) return;
    // Whole: it is the one shown, and the other is drawn over next.
    this.panel.uniforms.uLive!.value = back.texture;
    this.liveBack = 1 - this.liveBack;
    this.liveBand = 0;
    this.liveDrawn = true;
  }

  /** Puts the pulse `along` its line (0 at the bench, 1 at the pit), turned the way the line goes there. */
  private placePulse(along: number): void {
    const path = this.path;
    if (path.length < 2) return;
    const lengths = path.slice(1).map((point, index) => Math.hypot(point.x - path[index]!.x, point.z - path[index]!.z));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    let left = MathUtils.clamp(along, 0, 1) * total;
    let segment = 0;
    while (segment < lengths.length - 1 && left > lengths[segment]!) {
      left -= lengths[segment]!;
      segment += 1;
    }
    const a = path[segment]!;
    const b = path[segment + 1]!;
    const t = lengths[segment]! > 1e-6 ? left / lengths[segment]! : 0;
    this.pulse.position.set(a.x + (b.x - a.x) * t, this.floorY + 0.03, a.z + (b.z - a.z) * t);
    this.pulse.rotation.set(-Math.PI / 2, Math.atan2(-(b.z - a.z), b.x - a.x), 0);
    // It comes up as it leaves and goes down as it arrives.
    this.pulse.material.uniforms.uStrength!.value = Math.sin(Math.PI * MathUtils.clamp(this.travel, 0, 1)) ** 0.6;
    this.pulse.visible = true;
  }

  private geo<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }

  private keep<T extends Material>(material: T): T {
    this.materials.push(material);
    return material;
  }

  /** The panel's thin frame of graphite, the fins of copper at its two ends, and the band of ribs over its head. */
  private addFrame(shared: HallUniforms): void {
    const { x, z, width, height, bottom, fins } = GALLERY;
    const y = this.floorY + bottom;
    const bar = 0.07;
    const reach = fins.first + (fins.count - 1) * fins.pitch + 0.04;
    const parts: BufferGeometry[] = [];
    const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
      const g = new BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      parts.push(g.toNonIndexed());
      g.dispose();
    };
    // The frame round the face, standing a hand forward of it.
    block(x - width / 2 - bar, x + width / 2 + bar, y - bar, y, z - 0.07, z + 0.03);
    block(x - width / 2 - bar, x + width / 2 + bar, y + height, y + height + bar, z - 0.07, z + 0.03);
    for (const side of [-1, 1]) block(x + side * (width / 2 + bar / 2) - bar / 2, x + side * (width / 2 + bar / 2) + bar / 2, y - bar, y + height + bar, z - 0.07, z + 0.03);
    // What it hangs on: a dark back behind the panel and the fins, and the head over them.
    block(x - width / 2 - reach - 0.1, x + width / 2 + reach + 0.1, y - 0.1, y + height + 0.34, WORKSHOP.z + 0.04, WORKSHOP.z + 0.16);
    block(x - width / 2 - reach - 0.14, x + width / 2 + reach + 0.14, y + height + 0.26, y + height + 0.36, WORKSHOP.z + 0.04, z + 0.12);
    const frame = this.geo(mergeGeometries(parts)!);
    for (const g of parts) g.dispose();
    const frameMesh = new Mesh(frame, this.keep(litMaterial(shared, { colour: new Color(0.04, 0.039, 0.037), shine: 0.35, grain: 0.12 })));
    frameMesh.name = "Gallery:frame";
    this.root.add(frameMesh);

    // The fins: thin blades of copper, matt, a little light of their own at their feet.
    const copper = this.keep(litMaterial(shared, { colour: LAB_COLOURS.copper.clone().multiplyScalar(0.62), shine: 0.3, glow: LAB_COLOURS.copper, glowStrength: 0.07, grain: 0.22 }));
    const fin = this.geo(new BoxGeometry(0.026, height + 0.3, 0.2));
    const stand = new InstancedMesh(fin, copper, fins.count * 2);
    const place = new Matrix4();
    let n = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < fins.count; i += 1) {
        place.makeTranslation(x + side * (width / 2 + fins.first + i * fins.pitch), y + height / 2 + 0.03, z - 0.02);
        stand.setMatrixAt(n, place);
        n += 1;
      }
    }
    stand.instanceMatrix.needsUpdate = true;
    stand.name = "Gallery:fins";
    this.root.add(stand);
    // The band of short ribs over the panel's head, fin to fin.
    const span = width + 2 * reach;
    const ribs = Math.floor(span / fins.pitch);
    const rib = this.geo(new BoxGeometry(0.026, 0.2, 0.12));
    const band = new InstancedMesh(rib, copper, ribs);
    for (let i = 0; i < ribs; i += 1) {
      place.makeTranslation(x - span / 2 + (i + 0.5) * (span / ribs), y + height + bar + 0.1, z - 0.04);
      band.setMatrixAt(i, place);
    }
    band.instanceMatrix.needsUpdate = true;
    band.name = "Gallery:ribs";
    this.root.add(band);
  }

  /**
   * The bench under the panel: a console of graphite whose top slants to whoever comes — the six
   * small pictures lie on it —, with its head behind them, under the panel, and its foot a little
   * forward of its lip. Nothing of it crosses the pictures: until 20 Dec 2026 its top was turned
   * the wrong way about its own middle and stood through them, a bar across all six.
   */
  private addBench(shared: HallUniforms): void {
    const { x, bench } = GALLERY;
    const y = this.floorY;
    const back = WORKSHOP.z;
    const front = BENCH_FRONT;
    const half = bench.width / 2;
    const { topZ } = BENCH_SLOPE;
    const toe = front - bench.toe.back;
    // Its section, from its west end (z towards the hall, y up), drawn round: the foot set back
    // under the body, the body's underside, its face to the lip, up the slant to its head, and
    // back to the wall.
    const section: [number, number][] = [
      [back, 0],
      [toe, 0],
      [toe, bench.toe.height],
      [front, bench.toe.height],
      [front, bench.lip],
      [topZ, bench.back],
      [topZ, GALLERY.bottom - 0.08],
      [back, GALLERY.bottom - 0.08],
    ];
    const positions: number[] = [];
    const quad = (a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number]) => positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    // Its faces to the hall, from end to end.
    for (let i = 1; i < section.length - 1; i += 1) {
      const [z0, y0] = section[i]!;
      const [z1, y1] = section[i + 1]!;
      quad([x - half, y + y0, z0], [x + half, y + y0, z0], [x + half, y + y1, z1], [x - half, y + y1, z1]);
    }
    // Its two ends, as fans about a point inside the section.
    const mid: [number, number] = [(back + front) / 2, 0.5];
    for (const side of [-1, 1]) {
      for (let i = 0; i < section.length; i += 1) {
        const [z0, y0] = section[i]!;
        const [z1, y1] = section[(i + 1) % section.length]!;
        const a: [number, number, number] = [x + side * half, y + mid[1], mid[0]];
        const b: [number, number, number] = [x + side * half, y + y0, z0];
        const c: [number, number, number] = [x + side * half, y + y1, z1];
        if (side < 0) positions.push(...a, ...c, ...b);
        else positions.push(...a, ...b, ...c);
      }
    }
    const body = this.geo(new BufferGeometry());
    body.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
    body.computeVertexNormals();
    const mesh = new Mesh(body, this.keep(litMaterial(shared, { colour: new Color(0.052, 0.05, 0.047), shine: 0.45, grain: 0.2 })));
    mesh.name = "Gallery:bench";
    this.root.add(mesh);
    // A line of copper along its lip, and the light under it: indirect — a lamp nobody sees,
    // under the body, lights the foot it stands on and the floor before the bench.
    const lip = this.geo(new BoxGeometry(bench.width - 0.1, 0.014, 0.014));
    const line = new Mesh(lip, this.keep(new MeshBasicMaterial({ color: LAB_COLOURS.copper.clone().multiplyScalar(0.9) })));
    line.position.set(x, y + bench.lip - 0.03, front + 0.006);
    this.root.add(line);
    const vertexShader = /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    const glow = new ShaderMaterial({
      vertexShader,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          // On the foot: brightest under the body, where the lamp is, and fading to the floor and to its ends.
          float up = 0.18 + 0.82 * pow(vUv.y, 1.6);
          float along = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x);
          gl_FragColor = vec4(vec3(1.0, 0.47, 0.15) * up * along * 0.62, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.materials.push(glow);
    const foot = new Mesh(this.geo(new PlaneGeometry(bench.width - 0.08, bench.toe.height)), glow);
    foot.position.set(x, y + bench.toe.height / 2, toe + 0.004);
    foot.name = "Gallery:foot";
    this.root.add(foot);
    const wash = new ShaderMaterial({
      vertexShader,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          // On the floor: strongest at the bench's foot (the plane's far edge, laid flat), gone
          // not two metres out; softer towards its ends.
          float out_ = pow(vUv.y, 2.2);
          float along = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
          gl_FragColor = vec4(vec3(1.0, 0.42, 0.12) * out_ * along * 0.34, 1.0);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.materials.push(wash);
    const reach = 1.9;
    const pool = new Mesh(this.geo(new PlaneGeometry(bench.width + 1.2, reach)), wash);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, y + 0.012, toe + reach / 2);
    pool.renderOrder = 2;
    pool.name = "Gallery:wash";
    this.root.add(pool);
  }

  private addThumbs(): void {
    const count = this.pieces.length;
    if (count === 0) return;
    const positions = new Float32Array(count * 12);
    const uvs = new Float32Array(count * 8);
    const inside = new Float32Array(count * 8);
    const slot = new Float32Array(count * 4);
    const index: number[] = [];
    for (let i = 0; i < count; i += 1) {
      // Lower left, lower right, upper left, upper right: laid on the slant, its top away from whoever reads it.
      thumbCorners(i).forEach(([px, py, pz], corner) => {
        positions.set([px, this.floorY + py, pz], (i * 4 + corner) * 3);
        const u = corner % 2;
        const v = corner < 2 ? 0 : 1;
        uvs.set([(i + u) / count, v], (i * 4 + corner) * 2);
        inside.set([u, v], (i * 4 + corner) * 2);
        slot[i * 4 + corner] = i;
      });
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    }
    const geometry = this.geo(new BufferGeometry());
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
    geometry.setAttribute("inside", new BufferAttribute(inside, 2));
    geometry.setAttribute("slot", new BufferAttribute(slot, 1));
    geometry.setIndex(index);
    const mesh = new Mesh(geometry, this.thumbs);
    mesh.name = "Gallery:thumbs";
    this.root.add(mesh);
  }

  /** The copper laid in the floor: one line, out of the bench under the black hole's picture, along the bench's foot and across to the pit. */
  private addCopper(): void {
    const parts: BufferGeometry[] = [];
    const lay = (a: { x: number; z: number }, b: { x: number; z: number }) => {
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      if (length < 1e-4) return;
      const g = new BoxGeometry(length + 0.06, 0.012, 0.06);
      g.rotateY(Math.atan2(-(b.z - a.z), b.x - a.x));
      g.translate((a.x + b.x) / 2, this.floorY + 0.008, (a.z + b.z) / 2);
      parts.push(g.toNonIndexed());
      g.dispose();
    };
    // Only where the black hole has a picture on the bench.
    if (this.keeps.includes(true)) for (let step = 1; step < this.path.length; step += 1) lay(this.path[step - 1]!, this.path[step]!);
    if (parts.length === 0) return;
    const geometry = this.geo(mergeGeometries(parts)!);
    for (const g of parts) g.dispose();
    const mesh = new Mesh(geometry, this.keep(new MeshBasicMaterial({ color: new Color(0.62, 0.3, 0.14) })));
    mesh.name = "Gallery:copper";
    this.root.add(mesh);
  }

  /**
   * Paints the panel for an experiment: on the left its number, its name, what is done with it
   * and the two things the interface offers once it is looked at; on the rest, its picture.
   */
  private paintPanel(ctx: CanvasRenderingContext2D, w: number, h: number, index: number): void {
    const piece = this.pieces[index];
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, w, h);
    if (!piece) return;
    const fonts = this.fonts;
    const wordsEnd = Math.round(w * GALLERY.words);

    // Its picture, made for it — or, for a piece that has none, the catalogue's own capture, or a plate.
    const image = this.images[index] ?? null;
    const px = wordsEnd - Math.round(w * 0.03);
    const pw = w - px;
    if (!paintHero(ctx, piece.slug, px, 0, pw, h, image)) {
      if (image) {
        const shape = pw / h;
        const tall = image.naturalWidth / image.naturalHeight > shape;
        const sw = tall ? image.naturalHeight * shape : image.naturalWidth;
        const sh = tall ? image.naturalHeight : image.naturalWidth / shape;
        ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, px, 0, pw, h);
      } else if (this.missing.has(index)) paintMissing(ctx, px, 0, pw, h);
      else {
        ctx.fillStyle = "#11100f";
        ctx.fillRect(px, 0, pw, h);
      }
    }
    // The picture melts into the ground the words are on.
    const melt = ctx.createLinearGradient(px, 0, px + w * 0.2, 0);
    melt.addColorStop(0, "rgba(10, 9, 8, 1)");
    melt.addColorStop(1, "rgba(10, 9, 8, 0)");
    ctx.fillStyle = melt;
    ctx.fillRect(px, 0, w * 0.2 + 2, h);

    // The words.
    const left = Math.round(w * 0.047);
    const room = wordsEnd - left - Math.round(w * 0.012);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = label(28, fonts);
    track(ctx, 6);
    ctx.fillStyle = INK.signal;
    ctx.fillText(piece.label, left, 160);
    track(ctx, 0);

    // Its name: as large as two lines of it take. The film's is set as a film's is: in a serif, its second line in italics.
    const serif = piece.subtitle !== undefined;
    const face = (size: number, italic = false) => (serif ? `${italic ? "italic 400" : "500"} ${size}px Georgia, "Times New Roman", serif` : heading(size, fonts));
    let size = serif ? 104 : 112;
    let lines: string[] = [];
    for (; size >= 54; size -= 6) {
      ctx.font = face(size);
      lines = wrap(ctx, piece.title, room);
      if (lines.length <= (serif ? 1 : 2) && lines.every((line) => ctx.measureText(line).width <= room)) break;
    }
    ctx.fillStyle = INK.paper;
    let y = 160 + size * 1.02 + 22;
    for (const line of lines.slice(0, 2)) {
      ctx.font = face(size);
      ctx.fillText(line, left, y);
      y += size * 0.98;
    }
    if (piece.subtitle) {
      const second = Math.round(size * 0.86);
      ctx.font = face(second, true);
      ctx.fillText(piece.subtitle, left, y - size * 0.98 + second * 1.08);
      y += second * 1.08;
    }

    // What is done with it.
    ctx.font = body(31, fonts);
    ctx.fillStyle = INK.paper;
    y += 6;
    for (const line of wrap(ctx, piece.line, room, 2)) {
      ctx.fillText(line, left, y);
      y += 42;
    }

    // What the interface offers when the panel is looked at: its main action, and how it was made.
    ctx.font = body(31, fonts, 600);
    const wide = ctx.measureText(piece.action).width + 108;
    const top = y + 6;
    ctx.fillStyle = INK.signal;
    ctx.beginPath();
    ctx.roundRect(left, top, wide, 76, 5);
    ctx.fill();
    ctx.fillStyle = "#140a04";
    ctx.fillText(piece.action, left + 34, top + 49);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#140a04";
    const ax = left + wide - 58;
    ctx.beginPath();
    ctx.moveTo(ax, top + 38);
    ctx.lineTo(ax + 26, top + 38);
    ctx.moveTo(ax + 15, top + 27);
    ctx.lineTo(ax + 26, top + 38);
    ctx.lineTo(ax + 15, top + 49);
    ctx.stroke();
    ctx.font = label(25, fonts);
    ctx.fillStyle = INK.paper;
    const base = top + 76 + 58;
    ctx.fillText(piece.how, left + 6, base);
    ctx.fillRect(left + 6, base + 9, ctx.measureText(piece.how).width, 2);
  }

  /** Paints the six small pictures side by side, each with its number under it. */
  private paintAtlas(ctx: CanvasRenderingContext2D): void {
    this.pieces.forEach((piece, index) => {
      const x = index * SLOT.width;
      ctx.fillStyle = GROUND;
      ctx.fillRect(x, 0, SLOT.width, SLOT.height);
      const image = this.images[index] ?? null;
      if (!paintCover(ctx, piece.slug, x, 0, SLOT.width, SLOT.picture, image)) {
        if (image) {
          const [sx, sy, sw, sh] = crop(image.naturalWidth, image.naturalHeight, [0, 0, 1, 1], SLOT.width / SLOT.picture);
          ctx.drawImage(image, sx, sy, sw, sh, x, 0, SLOT.width, SLOT.picture);
        } else if (this.missing.has(index)) paintMissing(ctx, x, 0, SLOT.width, SLOT.picture);
        else {
          ctx.fillStyle = "#151413";
          ctx.fillRect(x, 0, SLOT.width, SLOT.picture);
        }
      }
      ctx.font = label(24, this.fonts);
      track(ctx, 4);
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = INK.paper;
      ctx.fillText(two(index + 1), x + SLOT.width / 2, SLOT.picture + 30);
      track(ctx, 0);
    });
  }
}
