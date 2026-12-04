import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  type CanvasTexture,
  type Texture,
} from "three";
import { faceVector, type FloorFurniture, type FloorStation, type StationId } from "@/game/world/places";
import { heading, INK, label, paintedTexture, track, wallText, type Fonts } from "@/game/world/text";
import { codeTexture, traceTexture } from "./Workshop";

/**
 * The Research Lab (Rick's brief of 3 Dec 2026, night): where ideas are tested, built and
 * programmed — the sketch room is where they are born. Four stations, each a specialty of
 * MilWeb, framed in the room's architecture (the bake's fins, panel, header and beams); what
 * happens in them is this file's. A station whoever comes to lights up, as a lamp is switched on
 * at a bench: its name over its screens comes up from a whisper, the light of its fins and a pool
 * of warm light on the floor in front of it come up, and its two monitors wake — each showing the
 * kind of work done there, with no words and no numbers: code and the shape of an application
 * (Development), a queue of agents at work and a signal (Intelligence), shaders running live
 * (Creative Engineering), a log of requests and a signal (Systems). The pieces of each station
 * hang on its screens and open as anywhere else in the building.
 *
 * Cheap on purpose: a few painted pictures shared by every monitor that shows them, two small
 * shaders, and per station a label, a pool and two strips, all eased from one number.
 */
export const RESEARCH = {
  /** How fast a station lights up as somebody comes, and goes back as they leave (1 / seconds). */
  ease: 3.2,
  /** Its name at rest, and lit (opacity). */
  label: { rest: 0.3, lit: 1 },
  /** Its monitors at rest and lit: how bright, and how fast what they show goes (of full speed). */
  monitor: { rest: 0.42, lit: 0.9, idle: 0.18 },
  /** The pool of light on the floor in front of it, lit: how strong, how deep into the room. */
  pool: { strength: 0.24, depth: 3.4 },
  /** The light of its fins, lit, over what the bake left there. */
  fin: 0.55,
  /** How fast code goes up a monitor, a trace across, a queue up, a log up (of the picture, a second). */
  speed: { code: 0.035, trace: 0.06, queue: 0.022, log: 0.09, diagram: 0.012 },
} as const;

/** What a station's two monitors show, left and right as one faces them. */
export const STATION_WORK: Record<StationId, readonly [Work, Work]> = {
  development: ["code", "diagram"],
  intelligence: ["queue", "trace"],
  creative: ["lens", "flow"],
  systems: ["log", "trace"],
  // The Media Studio's: the Creator Station has no desk; Editing Technology's shows the skill's code and the shape of its flow.
  creator: ["code", "trace"],
  technology: ["code", "diagram"],
};
type Work = "code" | "diagram" | "queue" | "trace" | "lens" | "flow" | "log";

/** The words of a station: its name (the same in every language: a name), and what it does, in the visitor's. */
export interface StationWords {
  readonly name: string;
  readonly line: string;
}

/** How lit a station is for a visitor at `distance` from where one stands at it (0 to 1): fully within its reach, nothing a long stride beyond. */
export function stationLight(distance: number, reach: number): number {
  return Math.min(1, Math.max(0, (reach + 1.2 - distance) / 1.2));
}

let seed = 1;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** The shape of an application, boxes and the ways between them, repeating across: no words. */
function diagramTexture(): CanvasTexture {
  seed = 23;
  const texture = paintedTexture(1024, 384, (ctx, width, height) => {
    ctx.fillStyle = "#0d0c0b";
    ctx.fillRect(0, 0, width, height);
    const columns = 4;
    const step = width / columns;
    const rows = [0.24, 0.5, 0.76].map((k) => k * height);
    const boxes: { x: number; y: number }[][] = [];
    for (let column = 0; column < columns; column += 1) {
      const x = column * step + step / 2;
      const here = rows.filter(() => random() < 0.75);
      boxes.push(here.map((y) => ({ x, y })));
    }
    ctx.lineWidth = 3;
    // The ways: from each box to one or two of the next column's, square-cornered.
    for (let column = 0; column < columns; column += 1) {
      const next = boxes[(column + 1) % columns]!;
      for (const from of boxes[column]!) {
        for (const to of next.filter(() => random() < 0.55)) {
          const toX = column === columns - 1 ? to.x + width : to.x;
          const lit = random() < 0.3;
          ctx.strokeStyle = lit ? INK.signal : "#3a3631";
          ctx.beginPath();
          ctx.moveTo(from.x + 70, from.y);
          ctx.lineTo((from.x + toX) / 2, from.y);
          ctx.lineTo((from.x + toX) / 2, to.y);
          ctx.lineTo(toX - 70, to.y);
          ctx.stroke();
          // What wraps round past the right edge comes in at the left.
          if (column === columns - 1) {
            ctx.beginPath();
            ctx.moveTo((from.x + toX) / 2 - width, to.y);
            ctx.lineTo(to.x - 70, to.y);
            ctx.stroke();
          }
        }
      }
    }
    for (const column of boxes) {
      for (const { x, y } of column) {
        ctx.fillStyle = "#1c1a17";
        ctx.fillRect(x - 70, y - 30, 140, 60);
        ctx.strokeStyle = random() < 0.25 ? INK.signal : INK.smoke;
        ctx.lineWidth = 3;
        ctx.strokeRect(x - 70, y - 30, 140, 60);
        ctx.fillStyle = INK.ash;
        ctx.fillRect(x - 50, y - 6, 60 + random() * 30, 6);
        ctx.fillStyle = "#4a4641";
        ctx.fillRect(x - 50, y + 8, 40 + random() * 40, 5);
      }
    }
  });
  texture.wrapS = RepeatWrapping;
  return texture;
}

/** A queue of tasks at work, one row each: a mark for how it is going, a name as a bar, a bar of progress. */
function queueTexture(): CanvasTexture {
  seed = 41;
  const rowHeight = 44;
  const rows = 24;
  const texture = paintedTexture(512, rows * rowHeight, (ctx, width) => {
    ctx.fillStyle = "#0d0c0b";
    ctx.fillRect(0, 0, width, rows * rowHeight);
    for (let row = 0; row < rows; row += 1) {
      const y = row * rowHeight;
      ctx.fillStyle = "#151311";
      ctx.fillRect(14, y + 6, width - 28, rowHeight - 12);
      const running = random() < 0.35;
      ctx.fillStyle = running ? INK.signal : INK.smoke;
      ctx.beginPath();
      ctx.arc(36, y + rowHeight / 2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK.ash;
      ctx.fillRect(58, y + 14, 60 + random() * 120, 6);
      ctx.fillStyle = "#4a4641";
      ctx.fillRect(58, y + 26, 40 + random() * 90, 5);
      // Its progress: done in the pale, under way in the one colour.
      const done = running ? 0.2 + random() * 0.6 : 1;
      ctx.fillStyle = "#2a2724";
      ctx.fillRect(width - 170, y + 19, 140, 6);
      ctx.fillStyle = running ? INK.signal : INK.smoke;
      ctx.fillRect(width - 170, y + 19, 140 * done, 6);
    }
  });
  texture.wrapT = RepeatWrapping;
  return texture;
}

/** A log of requests, a line each: a mark for how it went, where it went as a bar, how long it took as another. */
function logTexture(): CanvasTexture {
  seed = 59;
  const rowHeight = 18;
  const rows = 60;
  const texture = paintedTexture(512, rows * rowHeight, (ctx, width) => {
    ctx.fillStyle = "#0d0c0b";
    ctx.fillRect(0, 0, width, rows * rowHeight);
    for (let row = 0; row < rows; row += 1) {
      const y = row * rowHeight + 6;
      ctx.fillStyle = "#2a2724";
      ctx.fillRect(14, y, 44, 6);
      ctx.fillStyle = random() < 0.12 ? INK.signal : INK.smoke;
      ctx.fillRect(70, y, 22, 6);
      ctx.fillStyle = INK.ash;
      ctx.fillRect(104, y, 80 + random() * 180, 6);
      const took = 10 + random() * 60;
      ctx.fillStyle = "#4a4641";
      ctx.fillRect(width - 30 - took, y, took, 6);
    }
  });
  texture.wrapT = RepeatWrapping;
  return texture;
}

const SHADER_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Light bent round something heavy: a ring of the one colour, streaked as it turns, a dark heart. */
const LENS = /* glsl */ `
  uniform float time;
  uniform float level;
  uniform float aspect;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 2.2;
    float r = length(p);
    float a = atan(p.y, p.x);
    float bend = 0.55 + 0.04 * sin(a * 3.0 + time * 0.7);
    float ring = smoothstep(0.16, 0.0, abs(r - bend));
    float streak = 0.55 + 0.45 * sin(a * 9.0 - time * 1.6 + 6.0 / (r + 0.25));
    float disc = smoothstep(0.05, 0.0, abs(p.y * 3.2 - 0.25 * sin(p.x * 2.0 + time * 0.4))) * smoothstep(1.6, 0.4, abs(p.x));
    vec3 orange = vec3(1.0, 0.31, 0.0);
    vec3 ivory = vec3(0.925, 0.906, 0.871);
    vec3 col = vec3(0.04, 0.037, 0.034);
    col += orange * ring * streak;
    col += mix(orange, ivory, 0.35) * disc * 0.55;
    col *= smoothstep(0.28, 0.36, r);
    gl_FragColor = vec4(col * level, 1.0);
    #include <colorspace_fragment>
  }
`;

/** A field in motion drawn as its contour lines: one line in four in the one colour. */
const FLOW = /* glsl */ `
  uniform float time;
  uniform float level;
  uniform float aspect;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0) * 3.0;
    float v = sin(p.x * 1.7 + time * 0.6) + sin(p.y * 2.1 - time * 0.45) + sin((p.x + p.y) * 1.3 + time * 0.3) + 0.6 * sin(length(p) * 3.0 - time);
    float band = v * 2.4;
    float line = smoothstep(0.08, 0.0, abs(fract(band) - 0.5) - 0.42);
    float which = step(0.75, fract(floor(band) * 0.25));
    vec3 orange = vec3(1.0, 0.31, 0.0);
    vec3 smoke = vec3(0.47, 0.44, 0.42);
    vec3 col = vec3(0.04, 0.037, 0.034) + line * mix(smoke * 0.8, orange, which);
    gl_FragColor = vec4(col * level, 1.0);
    #include <colorspace_fragment>
  }
`;

interface Monitor {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial | ShaderMaterial>;
  readonly work: Work;
  /** The window on its picture that slides (a painted one), or null (a shader). */
  readonly map: Texture | null;
}

interface Lit {
  readonly station: FloorStation;
  weight: number;
  readonly label: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly pool: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly fins: Mesh<PlaneGeometry, MeshBasicMaterial>[];
  readonly monitors: Monitor[];
}

const POOL_COLOUR = new Color(1, 0.72, 0.48);
const FIN_COLOUR = new Color(INK.signal);

/**
 * The stations of the Research Lab: what lights up as somebody comes to one, and the monitors
 * on its desk. `monitors` are the floor's screens on furniture; each belongs to the station it
 * stands in. A visitor who asked for less motion gets monitors that stand still on a frame of
 * their work, and stations that light up all the same.
 */
export class Stations {
  readonly root = new Group();
  readonly textures: CanvasTexture[] = [];
  private readonly lit: Lit[] = [];
  private readonly pictures: Record<"code" | "trace" | "diagram" | "queue" | "log", CanvasTexture>;
  private readonly shaders: ShaderMaterial[] = [];
  private time = 0;

  constructor(
    stations: readonly FloorStation[],
    monitors: FloorFurniture["screens"],
    level: number,
    ceiling: number,
    words: Readonly<Record<StationId, StationWords>>,
    fonts: Fonts,
    private readonly still = false,
  ) {
    this.root.name = "Stations";
    this.pictures = { code: codeTexture(), trace: traceTexture(), diagram: diagramTexture(), queue: queueTexture(), log: logTexture() };
    this.textures.push(...Object.values(this.pictures));
    const poolTexture = paintedTexture(256, 128, (ctx, width, height) => {
      // Brightest at the station's edge of it (the top of the picture), fading into the room.
      const fall = ctx.createLinearGradient(0, 0, 0, height);
      fall.addColorStop(0, "rgba(255,255,255,1)");
      fall.addColorStop(0.5, "rgba(255,255,255,0.4)");
      fall.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = fall;
      ctx.fillRect(0, 0, width, height);
      const sides = ctx.createLinearGradient(0, 0, width, 0);
      sides.addColorStop(0, "rgba(0,0,0,1)");
      sides.addColorStop(0.18, "rgba(0,0,0,0)");
      sides.addColorStop(0.82, "rgba(0,0,0,0)");
      sides.addColorStop(1, "rgba(0,0,0,1)");
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = sides;
      ctx.fillRect(0, 0, width, height);
    });
    this.textures.push(poolTexture);

    for (const station of stations) {
      const [nx, nz] = faceVector(station.face);
      const middle = (station.x0 + station.x1) / 2;
      const wordsOf = words[station.id];
      // Its name, over its screens, on its panel.
      const { label: patch } = station;
      const texture = labelTexture(patch.width, patch.height, String(station.number).padStart(2, "0"), wordsOf.name, wordsOf.line, fonts);
      this.textures.push(texture);
      const name = wallText(texture, patch.width, patch.height);
      name.name = `Station:${station.id}`;
      name.material.opacity = RESEARCH.label.rest;
      place(name, middle, level + patch.centre, station.z + nz * 0.045, nx, nz);
      // The pool of light on the floor in front of it.
      const pool = new Mesh(
        new PlaneGeometry(station.x1 - station.x0 - 0.3, RESEARCH.pool.depth),
        new MeshBasicMaterial({ map: poolTexture, color: 0x000000, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
      );
      pool.name = `Station:${station.id}:pool`;
      pool.rotation.x = -Math.PI / 2;
      // The texture's top (its brightest) towards the wall.
      if (nz < 0) pool.rotation.z = Math.PI;
      pool.position.set(middle, level + 0.008, station.z + nz * (0.9 + RESEARCH.pool.depth / 2));
      pool.renderOrder = 2;
      pool.visible = false;
      // The light of its fins: over the line the bake set down each fin's inner face.
      const fins = [station.x0, station.x1].map((fx, end) => {
        const inward = end === 0 ? 1 : -1;
        const strip = new Mesh(
          new PlaneGeometry(0.05, ceiling - 0.3),
          new MeshBasicMaterial({ color: 0x000000, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false, side: DoubleSide }),
        );
        strip.name = `Station:${station.id}:fin`;
        strip.rotation.y = inward > 0 ? Math.PI / 2 : -Math.PI / 2;
        strip.position.set(fx + inward * 0.056, level + ceiling / 2, station.z + nz * 0.39);
        strip.visible = false;
        return strip;
      });
      // Its monitors: the screens on furniture between its fins, on its wall's side of the room.
      const mine = monitors
        .filter((screen) => screen.face === station.face && screen.x0 >= station.x0 && screen.x1 <= station.x1)
        // Left to right as one faces them.
        .sort((a, b) => (nz > 0 ? a.x0 - b.x0 : b.x0 - a.x0));
      const work = STATION_WORK[station.id];
      const shown = mine.map((screen, index) => this.monitor(screen, work[Math.min(index, 1)]!, level));
      this.root.add(name, pool, ...fins, ...shown.map((monitor) => monitor.mesh));
      this.lit.push({ station, weight: 0, label: name, pool, fins, monitors: shown });
    }
    this.paint();
  }

  /** The station the visitor is at (the most lit, lit at least half), or "": tests and tools read it. */
  get at(): StationId | "" {
    let best: Lit | null = null;
    for (const item of this.lit) if (item.weight >= 0.5 && (!best || item.weight > best.weight)) best = item;
    return best?.station.id ?? "";
  }

  /** One frame. `visitor` is where the visitor stands on the plan, or null (in the lift, or between floors). */
  update(delta: number, visitor: { x: number; z: number } | null): void {
    const step = 1 - Math.exp(-RESEARCH.ease * delta);
    for (const item of this.lit) {
      const { stand, reach } = item.station;
      const wanted = visitor ? stationLight(Math.hypot(visitor.x - stand.x, visitor.z - stand.z), reach) : 0;
      item.weight += (wanted - item.weight) * step;
      if (Math.abs(wanted - item.weight) < 0.002) item.weight = wanted;
    }
    if (!this.still) {
      this.time += delta;
      for (const item of this.lit) {
        const pace = RESEARCH.monitor.idle + (1 - RESEARCH.monitor.idle) * item.weight;
        for (const monitor of item.monitors) {
          const map = monitor.map;
          if (!map) continue;
          const speed = RESEARCH.speed[monitor.work as keyof typeof RESEARCH.speed] ?? 0;
          if (monitor.work === "trace" || monitor.work === "diagram") map.offset.x = (map.offset.x + delta * speed * pace) % 1;
          else map.offset.y = (map.offset.y + delta * speed * pace) % 1;
        }
      }
      for (const shader of this.shaders) shader.uniforms.time!.value += delta * (shader.userData.pace as number);
    }
    this.paint();
  }

  /** Everything that follows a station's light, from its weight. */
  private paint(): void {
    for (const item of this.lit) {
      const w = item.weight;
      item.label.material.opacity = RESEARCH.label.rest + (RESEARCH.label.lit - RESEARCH.label.rest) * w;
      item.pool.visible = w > 0.004;
      item.pool.material.color.copy(POOL_COLOUR).multiplyScalar(RESEARCH.pool.strength * w);
      for (const fin of item.fins) {
        fin.visible = w > 0.004;
        fin.material.color.copy(FIN_COLOUR).multiplyScalar(RESEARCH.fin * w);
      }
      const level = RESEARCH.monitor.rest + (RESEARCH.monitor.lit - RESEARCH.monitor.rest) * w;
      const pace = RESEARCH.monitor.idle + (1 - RESEARCH.monitor.idle) * w;
      for (const monitor of item.monitors) {
        const material = monitor.mesh.material;
        if (material instanceof ShaderMaterial) {
          material.uniforms.level!.value = level;
          material.userData.pace = pace;
        } else material.color.setScalar(level);
      }
    }
  }

  /** A monitor's face, a hair in front of the lamp the bake lit the desk with, showing `work`. */
  private monitor(screen: FloorFurniture["screens"][number], work: Work, level: number): Monitor {
    const width = screen.x1 - screen.x0 - 0.01;
    const height = screen.y1 - screen.y0 - 0.01;
    let material: MeshBasicMaterial | ShaderMaterial;
    let map: Texture | null = null;
    if (work === "lens" || work === "flow") {
      material = new ShaderMaterial({
        uniforms: { time: { value: work === "lens" ? 0 : 7 }, level: { value: RESEARCH.monitor.rest }, aspect: { value: width / height } },
        vertexShader: SHADER_VERTEX,
        fragmentShader: work === "lens" ? LENS : FLOW,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      material.userData.pace = RESEARCH.monitor.idle;
      this.shaders.push(material);
    } else {
      // Each its own window on a shared picture: a clone shares the picture, not the offset.
      const picture = this.pictures[work];
      const texture = picture.clone();
      const image = picture.image as HTMLCanvasElement;
      if (work === "trace" || work === "diagram") texture.repeat.set(((width / height) * image.height) / image.width, 1);
      else texture.repeat.set(1, ((height / width) * image.width) / image.height);
      texture.offset.set(random(), random());
      texture.needsUpdate = true;
      map = texture;
      material = new MeshBasicMaterial({ map: texture, color: new Color().setScalar(RESEARCH.monitor.rest), toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    }
    const mesh = new Mesh(new PlaneGeometry(width, height), material);
    mesh.name = `Work:${screen.id}`;
    const [nx, nz] = faceVector(screen.face);
    place(mesh, (screen.x0 + screen.x1) / 2, level + (screen.y0 + screen.y1) / 2, screen.z + nz * 0.008, nx, nz);
    return { mesh, work, map };
  }

  dispose(): void {
    for (const item of this.lit) {
      item.label.material.map?.dispose();
      item.label.material.dispose();
      item.label.geometry.dispose();
      item.pool.material.dispose();
      item.pool.geometry.dispose();
      for (const fin of item.fins) {
        fin.material.dispose();
        fin.geometry.dispose();
      }
      for (const monitor of item.monitors) {
        monitor.map?.dispose();
        monitor.mesh.material.dispose();
        monitor.mesh.geometry.dispose();
      }
    }
    for (const texture of this.textures) texture.dispose();
    this.textures.length = 0;
    this.lit.length = 0;
    this.root.clear();
  }
}

/** Sets a flat thing upright at (x, y, z), facing the way (nx, nz), still from then on. */
function place(mesh: Mesh, x: number, y: number, z: number, nx: number, nz: number): void {
  mesh.position.set(x, y, z);
  mesh.rotation.y = Math.atan2(nx, nz);
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
}

/** A station's name over its screens: its number in the one colour, its name, and what it does. */
function labelTexture(width: number, height: number, number: string, name: string, line: string, fonts: Fonts): CanvasTexture {
  const scale = 200;
  return paintedTexture(Math.round(width * scale), Math.round(height * scale), (ctx, _width, h) => {
    const big = Math.round(h * 0.46);
    ctx.font = heading(big, fonts);
    track(ctx, -Math.round(big * 0.02));
    ctx.fillStyle = INK.signal;
    ctx.fillText(number, 0, big);
    const indent = ctx.measureText(number).width + Math.round(big * 0.45);
    ctx.fillStyle = INK.paper;
    ctx.fillText(name.toUpperCase(), indent, big);
    ctx.font = label(Math.round(h * 0.2), fonts);
    track(ctx, Math.round(h * 0.03));
    ctx.fillStyle = INK.ash;
    ctx.fillText(line.toUpperCase(), indent, h - Math.round(h * 0.12));
  });
}
