import { BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial, Vector3, Vector4, type CanvasTexture } from "three";
import { STRIP } from "../fittings";
import { KEYS } from "../plan";
import { heading, paintedTexture, type Fonts } from "@/game/world/text";
import type { Mechanism } from "./mechanism";
import { keyPlace, onStrip, SOCKET, TRAYS } from "./plan";
import { IVORY, SIGNAL } from "./solids";

/**
 * The five keys on the chamfer of the pedestal, one a floor: plates of brushed metal in sockets, a number on each. From
 * across the room they are metal and nothing more. For somebody who comes near, the numbers and the thin gap round each
 * plate light up; the one of the floor looked at goes in and brightens, and the one decided on is of the colour of the
 * house. One mesh for the five, and nothing in the scene lights them: they carry the lamp over the miniature with them.
 */

/** How far off the strip a socket stands (metres): over the graphite of the wedge, which is a hair thicker than the strip is. */
const RIM = 0.0095;
/** The edge of a plate, cut at a slant: it is what catches the light. */
const BEVEL = 0.0045;
/** How far in a key goes. */
export const TRAVEL = 0.004;

/** What a corner is of, for the shader: the socket, the gap in it round the plate, the plate's sides, or its face, with the number. */
const OF = { socket: 0, gap: 1, plate: 2, face: 3 } as const;

/** One cell of the picture for each number, and its size. */
const CELL = { width: 144, height: 102 } as const;

/** The five, in the room. In `face`: where a corner is on its plate, how much light its side has, and in the last which key it is and what of it. */
export function keysGeometry(): BufferGeometry {
  const position: number[] = [];
  const face: number[] = [];
  const index: number[] = [];
  /** A flat piece by its corners, from the lower left. */
  const quad = (corners: readonly (readonly [along: number, up: number, off: number])[], light: number, code: number) => {
    const first = position.length / 3;
    corners.forEach(([along, up, off], i) => {
      position.push(...onStrip(along, up, off));
      face.push(i === 1 || i === 2 ? 1 : 0, i > 1 ? 1 : 0, light, code);
    });
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  /** The four sides of a block that narrows by `cut` from one height to the other, each with its own light: below, right, above, left. */
  const sides = (x0: number, x1: number, y0: number, y1: number, low: number, high: number, cut: number, lights: readonly [number, number, number, number], code: number) => {
    quad([[x0, y0, low], [x1, y0, low], [x1 - cut, y0 + cut, high], [x0 + cut, y0 + cut, high]], lights[0], code);
    quad([[x1, y0, low], [x1, y1, low], [x1 - cut, y1 - cut, high], [x1 - cut, y0 + cut, high]], lights[1], code);
    quad([[x1, y1, low], [x0, y1, low], [x0 + cut, y1 - cut, high], [x1 - cut, y1 - cut, high]], lights[2], code);
    quad([[x0, y1, low], [x0, y0, low], [x0 + cut, y0 + cut, high], [x0 + cut, y1 - cut, high]], lights[3], code);
  };
  for (let key = 0; key < KEYS.count; key += 1) {
    const { along0: x0, along1: x1, up0: y0, up1: y1 } = keyPlace(key);
    const code = (of: number) => key + of * 8;
    const [a, b, c, d] = [x0 - SOCKET, x1 + SOCKET, y0 - SOCKET, y1 + SOCKET];
    sides(a, b, c, d, -0.004, RIM, 0, [0.5, 0.35, 0.8, 0.6], code(OF.socket));
    quad([[a, c, RIM], [b, c, RIM], [b, d, RIM], [a, d, RIM]], 0.7, code(OF.gap));
    sides(x0, x1, y0, y1, RIM - TRAVEL - 0.002, KEYS.thick - BEVEL, 0, [0.42, 0.34, 0.7, 0.5], code(OF.plate));
    sides(x0, x1, y0, y1, KEYS.thick - BEVEL, KEYS.thick, BEVEL, [0.72, 0.62, 1.5, 1.05], code(OF.plate));
    quad([[x0 + BEVEL, y0 + BEVEL, KEYS.thick], [x1 - BEVEL, y0 + BEVEL, KEYS.thick], [x1 - BEVEL, y1 - BEVEL, KEYS.thick], [x0 + BEVEL, y1 - BEVEL, KEYS.thick]], 1, code(OF.face));
  }
  const made = new BufferGeometry();
  made.setAttribute("position", new BufferAttribute(Float32Array.from(position), 3));
  made.setAttribute("face", new BufferAttribute(Float32Array.from(face), 4));
  made.setIndex(index);
  return made;
}

/** The numbers, side by side, in the site's wide cut. */
function numbers(fonts: Fonts): CanvasTexture {
  return paintedTexture(CELL.width * TRAYS.length, CELL.height, (ctx) => {
    ctx.font = heading(Math.round(CELL.height * 0.46), fonts);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    TRAYS.forEach(({ mark }, i) => ctx.fillText(mark, CELL.width * (i + 0.5), CELL.height * 0.665));
    ctx.textAlign = "left";
  });
}

const METAL = new Color("#b79d7b");
const DARK = new Color("#12100e");

function keysMaterial(marks: CanvasTexture): ShaderMaterial {
  return new ShaderMaterial({
    name: "lobby-keys",
    uniforms: {
      uMarks: { value: marks },
      /** Of each key: how far in it is, how much it is looked at, how much it is decided on. */
      uKey: { value: TRAYS.map(() => new Vector4()) },
      uNear: { value: 0 },
      /** The way a key goes in, by its whole travel. */
      uIn: { value: new Vector3(-Math.sin(STRIP.tilt), -Math.cos(STRIP.tilt), 0).multiplyScalar(TRAVEL) },
      uMetal: { value: METAL },
      uIvory: { value: IVORY },
      uSignal: { value: SIGNAL },
      uInk: { value: DARK },
    },
    vertexShader: /* glsl */ `
      uniform vec4 uKey[${TRAYS.length}];
      uniform float uNear;
      uniform vec3 uIn;
      uniform vec3 uMetal;
      uniform vec3 uIvory;
      uniform vec3 uSignal;
      attribute vec4 face;
      varying vec3 vFilm;
      varying vec3 vSignal;
      varying vec3 vOn;
      varying vec2 vState;
      void main() {
        float of = floor( face.w / 8.0 );
        float which = face.w - of * 8.0;
        vec4 key = uKey[ int( which + 0.5 ) ];
        float gap = float( of == ${OF.gap.toFixed(1)} );
        float plate = float( of >= ${OF.plate.toFixed(1)} );
        vec3 at = position + uIn * key.x * plate;
        // The lamp over the miniature runs along the metal as one goes by.
        vec3 toEye = normalize( cameraPosition - at );
        vec3 halfway = normalize( toEye + vec3( 0.32, 0.89, 0.3 ) );
        float sheen = pow( max( dot( halfway, normalize( - uIn ) ), 0.0 ), 28.0 );
        vec3 metal = uMetal * face.z * ( 0.13 + 0.2 * uNear + 0.12 * sheen ) + uIvory * key.y * ( 0.3 * face.z );
        vec3 light = uIvory * ( 0.004 + 0.2 * uNear + 1.1 * key.y );
        vFilm = ( metal * plate + light * gap + vec3( 0.006 ) * ( 1.0 - plate - gap ) * face.z ) * ( 1.0 - key.z * ( plate + gap ) );
        vSignal = uSignal * key.z * ( plate * min( 1.12, 0.3 + 0.7 * face.z ) + gap * 0.5 );
        vOn = vec3( ( face.x + which ) / ${TRAYS.length.toFixed(1)}, face.y, float( of == ${OF.face.toFixed(1)} ) );
        vState = vec2( max( key.y, key.z ), uNear );
        gl_Position = projectionMatrix * modelViewMatrix * vec4( at, 1.0 );
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMarks;
      uniform vec3 uIvory;
      uniform vec3 uInk;
      varying vec3 vFilm;
      varying vec3 vSignal;
      varying vec3 vOn;
      varying vec2 vState;
      void main() {
        float mark = texture2D( uMarks, vOn.xy ).a * vOn.z;
        // Brushed along the plate, for whoever is near enough to see it.
        float brush = 1.0 + vState.y * 0.07 * ( fract( sin( floor( vOn.y * 60.0 ) * 12.9898 ) * 43758.5453 ) - 0.5 ) * vOn.z;
        // Lit from behind while the plate is metal; cut into it, dark, once the plate itself is lit.
        vec3 written = mix( uIvory * ( 0.05 + 0.95 * vState.y ), uInk, vState.x );
        gl_FragColor = vec4( mix( vFilm * brush, written, mark ), 1.0 );
        #include <tonemapping_fragment>
        gl_FragColor.rgb += vSignal * brush * ( 1.0 - mark );
        #include <colorspace_fragment>
      }`,
  });
}

export class Keys {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly marks: CanvasTexture;

  constructor(fonts: Fonts) {
    this.marks = numbers(fonts);
    this.mesh = new Mesh(keysGeometry(), keysMaterial(this.marks));
    this.mesh.name = "Lobby:keys";
    // It is made where it stands.
    this.mesh.matrixAutoUpdate = false;
  }

  /** As the miniature is now. */
  follow({ near, pressed, looked, chosen }: Mechanism): void {
    const { uKey, uNear } = this.mesh.material.uniforms;
    uNear!.value = near.value;
    (uKey!.value as Vector4[]).forEach((key, i) => key.set(pressed[i]!.value, looked[i]!.value, chosen[i]!.value, 0));
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.marks.dispose();
  }
}
