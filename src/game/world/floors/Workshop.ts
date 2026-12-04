import {
  CanvasTexture,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  Vector3,
} from "three";
import { faceVector, type FloorFurniture, type FloorRack } from "@/game/world/places";
import { INK, paintedTexture } from "@/game/world/text";

/**
 * What makes the Lab a workshop and not a gallery, in what moves: the machines in the racks
 * blinking, and the monitors on the benches running — code going by on one, a trace on the
 * other. Nothing here is a claim about anything: no words, no numbers. It is the look of work
 * going on.
 *
 * All of it is cheap on purpose: the lights of every machine are one draw call whose blinking
 * is worked out on the GPU from the time, and the monitors share two pictures painted once,
 * each slid along by its own offset.
 */
export const WORKSHOP = {
  /** Lights on each machine's plate, how big, and how far in from the plate's right edge. */
  leds: 5,
  led: { width: 0.034, height: 0.016, pitch: 0.05, inset: 0.1 },
  /** The machines' plates, as the bake lays them: the first's foot, each one's height and the step. */
  plate: { first: 0.2, height: 0.13, step: 0.17, top: 0.14 },
  /** How fast code goes up a monitor, and a trace across one (of the picture, a second). */
  scroll: 0.035,
  trace: 0.06,
  /** A monitor's picture, a little under full white: a lamp seen across a room. */
  level: 0.85,
} as const;

const VERTEX = /* glsl */ `
  attribute float phase;
  attribute float rate;
  varying vec3 vColor;
  varying float vPhase;
  varying float vRate;
  void main() {
    vColor = instanceColor;
    vPhase = phase;
    vRate = rate;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform float time;
  varying vec3 vColor;
  varying float vPhase;
  varying float vRate;
  void main() {
    // A machine's light: mostly on, off for a moment now and then; a busy one flickers.
    float t = fract(time * vRate + vPhase);
    float on = step(0.18, t) * (0.7 + 0.3 * step(0.5, fract(t * 7.0)));
    gl_FragColor = vec4(vColor * (0.12 + 0.88 * on), 1.0);
    #include <colorspace_fragment>
  }
`;

/** The lights of the machines in a row of racks: one instance each, blinking on the GPU. */
export class RackLights {
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly material: ShaderMaterial;

  constructor(racks: readonly FloorRack[], level: number, still = false) {
    const spots: { x: number; y: number; z: number; ry: number }[] = [];
    for (const rack of racks) {
      const [, nz] = faceVector(rack.face);
      const door = (nz > 0 ? rack.z1 : rack.z0) + nz * 0.012;
      const { plate, led, leds } = WORKSHOP;
      // Lights at the right-hand end of each plate, as whoever faces the door sees it.
      const right = nz > 0 ? rack.x1 : rack.x0;
      const along = nz > 0 ? -1 : 1;
      for (let y = plate.first; y + plate.height < rack.height - plate.top; y += plate.step) {
        for (let n = 0; n < leds; n += 1) {
          spots.push({ x: right + along * (led.inset + n * led.pitch), y: level + y + plate.height / 2, z: door, ry: nz > 0 ? 0 : Math.PI });
        }
      }
    }
    this.material = new ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      toneMapped: false,
      side: DoubleSide,
    });
    this.mesh = new InstancedMesh(new PlaneGeometry(WORKSHOP.led.width, WORKSHOP.led.height), this.material, spots.length);
    this.mesh.name = "RackLights";
    const matrix = new Matrix4();
    const orange = new Color(INK.signal);
    const ivory = new Color(INK.paper);
    const phases = new Float32Array(spots.length);
    const rates = new Float32Array(spots.length);
    // The same lights every visit: a sequence, not chance.
    let seed = 7;
    const next = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    spots.forEach((spot, index) => {
      matrix.makeRotationY(spot.ry).setPosition(new Vector3(spot.x, spot.y, spot.z));
      this.mesh.setMatrixAt(index, matrix);
      // One light in four is the one colour: activity; the rest are the pale of power.
      this.mesh.setColorAt(index, index % 4 === 1 ? orange : ivory);
      phases[index] = next();
      rates[index] = still ? 0 : 0.25 + next() * (index % 4 === 1 ? 2.4 : 0.6);
    });
    this.mesh.geometry.setAttribute("phase", new InstancedBufferAttribute(phases, 1));
    this.mesh.geometry.setAttribute("rate", new InstancedBufferAttribute(rates, 1));
    this.mesh.frustumCulled = false;
  }

  update(elapsed: number): void {
    this.material.uniforms.time!.value = elapsed;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }
}

/** Code as bars, a tall column that repeats from its foot to its head: no words. */
export function codeTexture(): CanvasTexture {
  const rowHeight = 22;
  const rows = 40;
  const texture = paintedTexture(512, rows * rowHeight, (ctx, width, height) => {
    ctx.fillStyle = "#0d0c0b";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#1a1816";
    ctx.fillRect(0, 0, 70, height);
    const inks = [INK.ash, INK.smoke, INK.paper, INK.smoke] as const;
    let seed = 11;
    const next = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    let indent = 0;
    for (let row = 0; row < rows; row += 1) {
      const y = row * rowHeight + 8;
      ctx.fillStyle = "#2a2724";
      ctx.fillRect(18, y, 30, 6);
      // A block opens, runs, and closes; now and then a blank line between blocks.
      if (next() < 0.12) {
        indent = 0;
        continue;
      }
      indent = Math.max(0, Math.min(3, indent + (next() < 0.35 ? 1 : next() < 0.3 ? -1 : 0)));
      let x = 86 + indent * 28;
      const words = 1 + Math.floor(next() * 4);
      for (let word = 0; word < words && x < width - 30; word += 1) {
        const length = 16 + Math.floor(next() * 80);
        ctx.fillStyle = (row * 3 + word) % 7 === 0 ? INK.signal : inks[(row + word) % inks.length]!;
        ctx.fillRect(x, y, Math.min(length, width - 24 - x), 6);
        x += length + 10;
      }
    }
  });
  texture.wrapT = RepeatWrapping;
  return texture;
}

/** A trace across a grid, the same at both ends so that it can run round: no axes, no numbers. */
export function traceTexture(): CanvasTexture {
  const texture = paintedTexture(1024, 320, (ctx, width, height) => {
    ctx.fillStyle = "#0d0c0b";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#221f1c";
    ctx.lineWidth = 2;
    for (let x = 0; x <= width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 40; y < height; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    // Whole periods across the width, so that the right edge meets the left.
    const wave = (x: number, a: number, b: number, c: number) =>
      height / 2 + a * Math.sin((x / width) * Math.PI * 2 * 3) + b * Math.sin((x / width) * Math.PI * 2 * 7 + 1) + c * Math.sin((x / width) * Math.PI * 2 * 17 + 2);
    for (const [colour, a, b, c, line] of [
      [INK.smoke, 50, 18, 6, 2],
      [INK.signal, 70, 26, 10, 3],
    ] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = line;
      ctx.beginPath();
      for (let x = 0; x <= width; x += 4) {
        const y = wave(x, a, b, c) + (colour === INK.smoke ? 40 : -20);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
  texture.wrapS = RepeatWrapping;
  return texture;
}

/** The monitors on the furniture: code going by on every other one, a trace on the rest. */
export class BenchScreens {
  readonly meshes: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  readonly textures: CanvasTexture[];
  private readonly code = codeTexture();
  private readonly trace = traceTexture();
  private readonly maps: { texture: CanvasTexture; axis: "x" | "y"; speed: number }[] = [];

  constructor(screens: FloorFurniture["screens"], level: number, private readonly still = false) {
    this.textures = [this.code, this.trace];
    screens.forEach((screen, index) => {
      const width = screen.x1 - screen.x0 - 0.01;
      const height = screen.y1 - screen.y0 - 0.01;
      const running = index % 2 === 0 ? "code" : "trace";
      // Each its own window on one of two pictures: a clone shares the picture, not the offset.
      const texture = (running === "code" ? this.code : this.trace).clone();
      // As much of the picture as the monitor is tall for its width, so the bars keep their shape.
      if (running === "code") texture.repeat.set(1, (height / width) * (512 / (22 * 40)));
      else texture.repeat.set(0.5, 1);
      if (running === "code") texture.offset.y = (index * 0.37) % 1;
      else texture.offset.x = (index * 0.29) % 1;
      texture.needsUpdate = true;
      const material = new MeshBasicMaterial({
        map: texture,
        color: new Color(WORKSHOP.level, WORKSHOP.level, WORKSHOP.level),
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      const mesh = new Mesh(new PlaneGeometry(width, height), material);
      mesh.name = `Work:${screen.id}`;
      const [nx, nz] = faceVector(screen.face);
      mesh.position.set((screen.x0 + screen.x1) / 2 + nx * 0.008, level + (screen.y0 + screen.y1) / 2, screen.z + nz * 0.008);
      mesh.rotation.y = Math.atan2(nx, nz);
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      this.meshes.push(mesh);
      this.maps.push({ texture, axis: running === "code" ? "y" : "x", speed: running === "code" ? WORKSHOP.scroll : WORKSHOP.trace });
    });
  }

  update(delta: number): void {
    if (this.still) return;
    for (const { texture, axis, speed } of this.maps) {
      if (axis === "y") texture.offset.y = (texture.offset.y + delta * speed) % 1;
      else texture.offset.x = (texture.offset.x + delta * speed) % 1;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.material.map?.dispose();
      mesh.material.dispose();
      mesh.geometry.dispose();
    }
    this.code.dispose();
    this.trace.dispose();
  }
}
