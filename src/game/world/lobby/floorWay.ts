import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, ShaderMaterial, type Material } from "three";
import { HQ, STAIRS_BOTTOM_Z, type Vec3 } from "@/game/world/layout";
import { inMiniature, intoCabin, LINE, LINE_AT_REST, MODEL, wayFrom, type Origin, type Turn } from "./plan";
import type { PlanPoint } from "@/game/staff/navigation";

/**
 * The way to the lifts, in light (23 Dec 2026): up the miniature's steps to its door, and, along the bar of pale
 * metal let into the hall's floor, from where the floor was chosen to the panel the lifts are called from. It runs
 * once, and then it stays as it is until the visitor rides, changes their mind or lets go of it: nothing pulses.
 * It is part of the floor: opaque, under everybody's feet and shadow, and hidden by whatever stands on it.
 *
 * When the lift that was called is there, the light goes on by one more stretch: from the line to that door, and in
 * (24 Dec 2026). It is another band with a clock of its own; the first is not lit again for it.
 */

/** One band of a way: its turns, how wide it is, and when the light comes to its start and to each metre of it. */
interface Strand {
  readonly turns: readonly Turn[];
  readonly width: number;
  readonly proud: number;
  readonly from?: number;
  /** Seconds to a metre. */
  readonly each?: number;
}

const minus = (a: Vec3, b: Vec3): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Bands lying on the faces their turns name. In `uv`: when the light comes to a point, and where across the band it is. */
export function strands(list: readonly Strand[]): BufferGeometry {
  const [position, normal, uv]: [number[], number[], number[]] = [[], [], []];
  for (const { turns, width, proud, from = 0, each = 0 } of list) {
    let along = 0;
    for (let index = 1; index < turns.length; index += 1) {
      const [a, b] = [turns[index - 1]!, turns[index]!];
      const span = minus(b.at, a.at);
      const long = Math.hypot(...span);
      if (long < 1e-4) continue;
      if (b.unseen) {
        along += long;
        continue;
      }
      const way: Vec3 = [span[0] / long, span[1] / long, span[2] / long];
      const up = b.up;
      const side = cross(way, up);
      // At a corner on one face each band runs half its width on, so that the corner is filled.
      const next = turns[index + 1];
      const past = next && next.up === up ? width / 2 : 0;
      const before = index > 1 && a.up === up && !a.unseen ? width / 2 : 0;
      const corner = (s: number, half: number) => {
        position.push(...([0, 1, 2] as const).map((axis) => a.at[axis] + way[axis] * s + side[axis] * half * width * 0.5 + up[axis] * proud));
        normal.push(...up);
        uv.push(from + (along + Math.min(long, Math.max(0, s))) * each, half * 0.5 + 0.5);
      };
      const [start, end] = [-before, long + past];
      for (const [s, half] of [[start, -1], [end, 1], [end, -1], [start, -1], [start, 1], [end, 1]] as const) corner(s, half);
      along += long;
    }
  }
  const made = new BufferGeometry();
  made.setAttribute("position", new Float32BufferAttribute(position, 3));
  made.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  made.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return made;
}

/** Up the miniature: from the reading strip across its little plaza, step by step, over the terrace and in at the door. */
export function stepsOfTheModel(): readonly Turn[] {
  const { podium, stairs, portal } = HQ;
  const up: Vec3 = [0, 1, 0];
  const front: Vec3 = [1, 0, 0];
  const turns: Turn[] = [
    { at: inMiniature([0, 0, MODEL.apron]), up },
    { at: inMiniature([0, 0, STAIRS_BOTTOM_Z]), up },
  ];
  for (let step = stairs.risers - 1; step >= 0; step -= 1) {
    const z = podium.frontZ + stairs.tread * step;
    const top = podium.height - stairs.rise * step;
    turns.push({ at: inMiniature([0, top - stairs.rise, z]), up: front }, { at: inMiniature([0, top, z]), up: front });
    turns.push({ at: inMiniature([0, top, z]), up }, { at: inMiniature([0, top, step > 0 ? z - stairs.tread : -portal.depth + 0.2]), up });
  }
  return turns;
}

/** The bar as it lies, before anybody has chosen: for the hall's one mesh of pale metal (fittings.ts). */
export const barAtRest = (): BufferGeometry => strands(LINE_AT_REST.map((turns) => ({ turns, width: LINE.width, proud: LINE.proud })));

/** The colour of the house, as light; and the metal it goes back to. */
const LIT = new Color("#ff4f00").multiplyScalar(1.15);
const METAL = new Color("#5b4c37");

const lightOf = (): ShaderMaterial =>
  new ShaderMaterial({
    name: "lobby-way",
    uniforms: { uHead: { value: 0 }, uFade: { value: 0 }, uLit: { value: LIT }, uMetal: { value: METAL } },
    vertexShader: "varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }",
    fragmentShader: `
      uniform float uHead; uniform float uFade; uniform vec3 uLit; uniform vec3 uMetal; varying vec2 vAt;
      void main() {
        if ( vAt.x > uHead ) discard;
        // Brighter along its middle, as a line of light behind a thin slot is; hot where it is still running.
        float across = 1.0 - smoothstep( 0.18, 0.5, abs( vAt.y - 0.5 ) );
        float front = smoothstep( uHead - 0.12, uHead, vAt.x );
        vec3 lit = uLit * ( 0.62 + 0.5 * across ) + vec3( 0.35, 0.2, 0.08 ) * front;
        gl_FragColor = vec4( mix( uMetal, lit, uFade ), 1.0 );
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

/** How long the light stays on its way out (seconds): a change of mind is seen as one. */
const OUT = 0.22;
/** How fast it goes on into a cabin (metres a second): slower than along the hall, somebody is about to follow it. */
const INTO_PACE = 6.5;

export class FloorWay {
  readonly root = new Group();
  private readonly material = lightOf();
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly steps = stepsOfTheModel();
  private readonly stepsLength = this.steps.slice(1).reduce((sum, turn, index) => sum + Math.hypot(...minus(turn.at, this.steps[index]!.at)), 0);
  /** What is asked for: which choice it is, and where it was made. Null for none. */
  private asked: { readonly count: number; readonly from: Origin; readonly at: PlanPoint | null } | null = null;
  private shown: number | null = null;
  private clock = 0;
  private whole = 0;
  /** The last stretch, into the cabin that answered: which is asked for, which is laid, and its own clock. */
  private readonly lastLight = lightOf();
  private readonly last: Mesh<BufferGeometry, ShaderMaterial>;
  private cabin: number | null = null;
  private laid: number | null = null;
  private since = 0;
  private span = 0;

  constructor() {
    this.root.name = "Lobby:way";
    this.mesh = new Mesh(new BufferGeometry(), this.material);
    this.mesh.name = "Lobby:lit";
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.last = new Mesh(new BufferGeometry(), this.lastLight);
    this.last.name = "Lobby:lit:cabin";
    this.last.visible = false;
    this.last.frustumCulled = false;
    this.root.add(this.mesh, this.last);
  }

  /** Lights the way for a choice, or, with null, puts it out. The same choice again changes nothing. */
  ask(choice: { readonly count: number; readonly from: Origin; readonly at: PlanPoint | null } | null): void {
    if (this.asked?.count === choice?.count) return;
    this.asked = choice;
  }

  /** Goes on into a cabin, the one that has answered; with null, that stretch goes out. */
  enter(cabin: number | null): void {
    this.cabin = cabin;
  }

  /** The cabin the light goes into, and how far along that stretch it is (0 to 1): tests and tools read it. */
  get into(): { readonly cabin: number | null; readonly along: number } {
    return { cabin: this.laid, along: this.laid === null || this.span === 0 ? 0 : Math.min(1, this.since / this.span) };
  }

  /** The choice that is lit, how much of its way is (0 to 1), and whether it is at its end: tests and tools read it. */
  get report(): { readonly count: number | null; readonly along: number } {
    return { count: this.shown, along: this.shown === null || this.whole === 0 ? 0 : Math.min(1, this.clock / this.whole) };
  }

  private lay(from: Origin, at: PlanPoint | null): void {
    const way = wayFrom(from, at);
    const length = way.slice(1).reduce((sum, turn, index) => sum + Math.hypot(...minus(turn.at, way[index]!.at)), 0);
    this.mesh.geometry.dispose();
    this.mesh.geometry = strands([
      // The miniature's own door is lit for every choice, wherever it was made.
      { turns: this.steps, width: 0.011, proud: 0.0016, each: LINE.steps / this.stepsLength },
      { turns: way, width: LINE.width * 1.5, proud: LINE.proud + 0.001, from: from === "model" ? LINE.steps : 0, each: 1 / LINE.pace },
    ]);
    this.whole = Math.max(LINE.steps, (from === "model" ? LINE.steps : 0) + length / LINE.pace);
  }

  update(delta: number, calm: boolean): void {
    const { uniforms } = this.material;
    const wanted = this.asked?.count ?? null;
    if (this.shown !== wanted) {
      // What was lit goes out first; then what is asked for now, from its beginning.
      const fade = calm || this.shown === null ? 0 : Math.max(0, (uniforms.uFade!.value as number) - delta / OUT);
      uniforms.uFade!.value = fade;
      if (fade === 0) {
        this.shown = wanted;
        this.clock = 0;
        if (this.asked) this.lay(this.asked.from, this.asked.at);
        uniforms.uFade!.value = this.asked ? 1 : 0;
      }
    } else if (this.shown !== null) this.clock = calm ? this.whole + 1 : Math.min(this.whole + 1, this.clock + delta);
    this.mesh.visible = (uniforms.uFade!.value as number) > 0;
    uniforms.uHead!.value = this.shown === null ? 0 : calm ? this.whole + 1 : this.clock;
    this.goOn(delta, calm);
  }

  /** The last stretch: it begins when the light of the way is there, and goes out with it. */
  private goOn(delta: number, calm: boolean): void {
    const { uniforms } = this.lastLight;
    const there = this.shown !== null && this.clock >= this.whole - 0.25;
    const wanted = this.shown !== null && this.asked !== null ? this.cabin : null;
    if (this.laid !== wanted) {
      const fade = calm || this.laid === null ? 0 : Math.max(0, (uniforms.uFade!.value as number) - delta / OUT);
      uniforms.uFade!.value = fade;
      if (fade === 0 && (wanted === null || there || calm)) {
        this.laid = wanted;
        this.since = 0;
        if (wanted !== null) {
          const way = intoCabin(wanted);
          const long = way.slice(1).reduce((sum, turn, index) => sum + Math.hypot(...minus(turn.at, way[index]!.at)), 0);
          this.last.geometry.dispose();
          this.last.geometry = strands([{ turns: way, width: LINE.width * 1.5, proud: LINE.proud + 0.0016, each: 1 / INTO_PACE }]);
          this.span = long / INTO_PACE;
        }
        uniforms.uFade!.value = wanted === null ? 0 : 1;
      }
    } else if (this.laid !== null) this.since = calm ? this.span + 1 : Math.min(this.span + 1, this.since + delta);
    this.last.visible = (uniforms.uFade!.value as number) > 0;
    uniforms.uHead!.value = this.laid === null ? 0 : calm ? this.span + 1 : this.since;
  }

  dispose(): void {
    for (const mesh of [this.mesh, this.last]) {
      mesh.geometry.dispose();
      (mesh.material as Material).dispose();
    }
    this.root.clear();
  }
}
