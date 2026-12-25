import { ShaderMaterial, Vector4, type BufferGeometry } from "three";
import { HQ, type Vec3 } from "@/game/world/layout";
import { CUT, endsAt, openingAt, TRAYS, type Tray } from "./plan";
import { dressing, groundFloor, LAMP, SCENES } from "./scenes";
import { BRIGHTEST, IVORY, Kit, KIND, litGeometry, SIGNAL, TONE, type Caster, type Storey, type Tone } from "./solids";

/**
 * What is behind the front of the miniature: the ground floor, the wall at the back and the arch's own two sides closing
 * it, and the five trays. One geometry, one material, one draw: every corner carries the light that falls on it and says
 * which tray it goes with, and the shader is told how far out each tray is and how it is lit.
 */

/** Lines across a floor where things stand on it, so that it has corners for their shadows to be kept at. */
function linesFor(from: number, to: number, every: number, casters: readonly Caster[], axis: 0 | 2, round: number, apart: number): number[] {
  const wanted = casters.flatMap(({ low, high }) => [low[axis] - round, low[axis], high[axis], high[axis] + round]);
  const lines = [from, to];
  // The things first; then, where there is nothing, enough for the light to fall off along it.
  const steps = Math.ceil((to - from) / every);
  for (const at of [...wanted, ...Array.from({ length: steps - 1 }, (_, i) => from + ((to - from) * (i + 1)) / steps)]) {
    if (at > from + apart && at < to - apart && lines.every((line) => Math.abs(line - at) >= apart)) lines.push(at);
  }
  return lines.sort((a, b) => a - b);
}

/** A floor as squares between lines, lit at every crossing. */
function floorOf(kit: Kit, x0: number, x1: number, z0: number, z1: number, plain: boolean): void {
  const xs = linesFor(x0, x1, 3.2, kit.casters, 0, 0.5, plain ? 0.9 : 0.42);
  const zs = linesFor(z0, z1, 1.9, kit.casters, 2, 0.6, plain ? 0.9 : 0.42);
  kit.grid(xs, zs, TONE.floor);
}

/** A tray itself: its floor; its front, in three bands, the one in the middle the line that is lit; its ends, cut to the arch; and what is seen of it from under. */
function plate(kit: Kit, tray: Tray, plain: boolean): void {
  const { front, back, slab } = CUT;
  floorOf(kit, tray.x0, tray.x1, back, front, plain);
  const ends = (y: number) => endsAt(tray, y);
  const band = (high: number, low: number, of: Tone, line = false) => {
    const [[a, b], [c, d]] = [ends(high), ends(low)];
    const columns = plain ? 2 : 6;
    for (let i = 0; i < columns; i += 1) {
      const x = (from: number, to: number, k: number) => from + ((to - from) * k) / columns;
      kit.face([[x(c, d, i), low, front], [x(c, d, i + 1), low, front], [x(a, b, i + 1), high, front], [x(a, b, i), high, front]], of, line ? KIND.edge : KIND.lit);
    }
  };
  band(0, -0.08, TONE.sand);
  band(-0.08, -0.27, TONE.bronze, true);
  band(-0.27, -slab, TONE.graphite);
  const [[a, b], [c, d]] = [ends(0), ends(-slab)];
  kit.face([[c, -slab, back], [c, -slab, front], [a, 0, front], [a, 0, back]], TONE.bronze);
  kit.face([[d, -slab, front], [d, -slab, back], [b, 0, back], [b, 0, front]], TONE.bronze);
  kit.face([[c, -slab, back], [d, -slab, back], [d, -slab, front], [c, -slab, front]], TONE.wall);
}

/** Where the hollow begins, behind the arch and its front (Miniature.ts). */
const HOLLOW = -0.2;

/** The wall behind a storey, and the arch's sides to either hand of it, from its floor to the next. */
function walls(kit: Kit, base: number, low: number, high: number): void {
  const at = (y: number, along: number, z: number): Vec3 => {
    const [left, right] = openingAt(base + y);
    return [left + (right - left) * along, y, z];
  };
  const rows = [low, (low + high) / 2, high];
  const columns = 5;
  // From right behind the arch, where its shadow has a line of its own, shut or open.
  const deep = [HOLLOW, -1.6, -4.4, CUT.wall];
  for (let j = 0; j + 1 < rows.length; j += 1) {
    const [y0, y1] = [rows[j]!, rows[j + 1]!];
    for (let i = 0; i < columns; i += 1) {
      const [u0, u1] = [i / columns, (i + 1) / columns];
      kit.face([at(y0, u0, CUT.wall), at(y0, u1, CUT.wall), at(y1, u1, CUT.wall), at(y1, u0, CUT.wall)], TONE.wall);
    }
    for (let i = 0; i + 1 < deep.length; i += 1) {
      const [z0, z1] = [deep[i]!, deep[i + 1]!];
      kit.face([at(y0, 0, z0), at(y0, 0, z1), at(y1, 0, z1), at(y1, 0, z0)], TONE.wall);
      kit.face([at(y0, 1, z1), at(y0, 1, z0), at(y1, 1, z0), at(y1, 1, z1)], TONE.wall);
    }
  }
}

/** The whole of it, in the building's metres, every tray where it is put away. */
export function interiorGeometry(plain = false): BufferGeometry {
  const last = TRAYS.at(-1)!;
  const parts: Parameters<typeof litGeometry>[0][number][] = [];
  const nothing: readonly Caster[] = [];

  // The ground floor, and what closes it.
  const first = TRAYS[0]!;
  const ground = new Kit();
  groundFloor(ground, plain);
  const [left, right] = openingAt(CUT.ground);
  const step = -0.25;
  floorOf(ground, left, right, CUT.wall, step, plain);
  ground.face([[left, -0.14, step], [right, -0.14, step], [right, 0, step], [left, 0, step]], TONE.sand);
  const under = first.y - CUT.slab - CUT.ground;
  const hall: Storey = { ceiling: under, x0: left + 2, x1: right - 2, front: CUT.front };
  const round = new Kit();
  walls(round, CUT.ground, -0.14, under);
  parts.push({ kit: ground, part: 0, base: CUT.ground, storey: hall }, { kit: round, part: 0, base: CUT.ground, storey: hall, casters: nothing });

  for (const tray of TRAYS) {
    const kit = new Kit();
    SCENES[tray.floor](kit, plain);
    if (!plain) dressing(kit, tray);
    plate(kit, tray, plain);
    const gable = tray === last;
    const ceiling = gable ? CUT.crown + 0.3 : CUT.storey - CUT.slab;
    const [x0, x1] = endsAt(tray, ceiling - 0.1);
    const storey: Storey = { ceiling, x0, x1, front: CUT.front, ...(gable ? { lamp: { at: LAMP, strength: 1.5 } } : {}) };
    const wall = new Kit();
    walls(wall, tray.y, -CUT.slab, gable ? HQ.arch.innerApexY - 0.001 - tray.y : CUT.storey - CUT.slab);
    parts.push({ kit, part: tray.index + 1, base: tray.y, storey }, { kit: wall, part: 0, base: tray.y, storey, casters: nothing });
  }
  return litGeometry(parts);
}

/** The front edge of a tray that is looked at: as bright as anything on it. */
const LOOKED = IVORY.clone().multiplyScalar(1.3);

/** The one material of it. */
export function interiorMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: "lobby-cutaway",
    uniforms: {
      // Of each part, what stands still first: how far out it is (metres), how bright, and how much its front edge is looked at and decided on.
      uPart: { value: Array.from({ length: TRAYS.length + 1 }, () => new Vector4(0, 1, 0, 0)) },
      uSignal: { value: SIGNAL },
      uLooked: { value: LOOKED },
    },
    vertexShader: /* glsl */ `
      uniform vec4 uPart[${TRAYS.length + 1}];
      uniform vec3 uSignal;
      uniform vec3 uLooked;
      attribute vec4 lit;
      varying vec3 vFilm;
      varying vec3 vSignal;
      void main() {
        float code = floor( lit.a * 255.0 + 0.5 );
        float kind = floor( code / 8.0 );
        vec4 part = uPart[ int( code - kind * 8.0 ) ];
        vec3 seen = lit.rgb * lit.rgb * ${BRIGHTEST.toFixed(1)} * part.y;
        float edge = float( kind == ${KIND.edge.toFixed(1)} );
        float accent = float( kind == ${KIND.accent.toFixed(1)} );
        // The edge goes from the metal it is to ivory and, decided on, to the colour of the house. That colour is not put
        // through the film, as nowhere in the lobby it is: it is the same on the edge, on the floor and in the words.
        float chosen = edge * part.w;
        vFilm = mix( seen, uLooked, edge * part.z ) * ( 1.0 - chosen ) * ( 1.0 - accent );
        vSignal = uSignal * ( chosen * 1.12 + accent * ( 0.5 + 0.5 * min( seen.r, 1.1 ) ) );
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position.xy, position.z + part.x, 1.0 );
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vFilm;
      varying vec3 vSignal;
      void main() {
        gl_FragColor = vec4( vFilm, 1.0 );
        #include <tonemapping_fragment>
        gl_FragColor.rgb += vSignal;
        #include <colorspace_fragment>
      }`,
  });
}
