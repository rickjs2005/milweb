import { Color, FrontSide, ShaderMaterial, Vector3, Vector4, type Side, type Texture } from "three";
import { NOISE_GLSL } from "../lab/shading";
import { ROOM, SKYLIGHT, SUN, TABLE, BENCHES } from "./plan";

/**
 * The atelier's light and its materials, worked out in one program for the room and everything in
 * it (merged geometries, a tone for each vertex): warm concrete, natural wood, ivory paper, charcoal
 * and graphite, and the brand's orange kept for small things. The light is the room's own and is
 * never baked: the sun through the skylight (a patch on the floor, cut by the panes' bars and by the
 * tables, which stand in its way), the sky's softer light under the opening, the warm light the room
 * gives back, and the lamps on the benches. Nothing of this touches the other floors.
 */

/** The tones a vertex can have: its colour is the palette's, its finish worked out by kind. */
export const TONE = {
  paper: 0,
  charcoal: 1,
  wood: 2,
  woodDark: 3,
  concrete: 4,
  steel: 5,
  orange: 6,
  green: 7,
  terracotta: 8,
  brass: 9,
  lamp: 10,
  cork: 11,
  plaster: 12,
  berry: 13,
  leaf: 14,
  floor: 15,
  ink: 16,
  /** The coffee farm's light green terraces and its dark green bushes (CoffeeBook). */
  meadow: 17,
  bush: 18,
  /** The pieces' own objects (objects.ts): water, a trophy's silver, a street's brick. */
  sea: 19,
  silver: 20,
  brick: 21,
} as const;

/** The palette, in the order of TONE (sRGB). */
const PALETTE = [
  "#efe6d3",
  "#2b2724",
  "#b49c80",
  "#5e4a3a",
  "#a39a8e",
  "#3b3936",
  "#ff5a12",
  "#2f5a3a",
  "#b5805e",
  "#b89259",
  "#ffe7c2",
  "#b98d5c",
  "#e6ddcd",
  "#b3271c",
  "#6f9a45",
  "#8f867b",
  "#1b1a19",
  "#9dbb62",
  "#3f7436",
  "#3f9a90",
  "#d3d0c8",
  "#a9573d",
];
const PALETTE_GLSL = PALETTE.map((hex) => {
  const colour = new Color(hex).convertSRGBToLinear();
  return `vec3(${colour.r.toFixed(4)}, ${colour.g.toFixed(4)}, ${colour.b.toFixed(4)})`;
}).join(",\n    ");

/** The lamps on the benches: where (over the floor) and how strong. Four at most. */
export const LAMPS: readonly { x: number; y: number; z: number; strength: number }[] = [
  { x: 7.3, y: 1.55, z: -2.35, strength: 1.9 },
  { x: 2.6, y: 1.55, z: -2.2, strength: 0.9 },
  { x: -10.8, y: 1.6, z: -2.4, strength: 1.0 },
  { x: -0.9, y: 1.6, z: -14.95, strength: 0.75 },
];

/** The tables and benches that stand in the sun's way, as boxes (their tops: what casts a shadow). */
function shadeBoxes(): Vector4[] {
  const list = [TABLE, BENCHES.coffee, BENCHES.concepts, BENCHES.wave, BENCHES.showcases, BENCHES.artist];
  // Each as two vec4: (x0, y0, z0, -) and (x1, y1, z1, -); the top only, a hand thick: its legs leave the light through.
  return list.flatMap((box) => [new Vector4(box.x0, box.height - 0.09, box.z0, 0), new Vector4(box.x1, box.height, box.z1, 0)]);
}

/** What every atelier material shares, by reference: one update a frame serves them all. */
export interface AtelierUniforms {
  uFloorY: { value: number };
  uTime: { value: number };
  /** How much of the sun there is (0 to 1): the presentation's first moment, and a modest machine, may dim it. */
  uSun: { value: number };
  /** The lamps, each (x, y, z, strength). */
  uLamps: { value: Vector4[] };
  /** The light over the piece the visitor is at (x, y, z, strength): 0 while they are at none. */
  uSpot: { value: Vector4 };
}

export function atelierUniforms(floorY: number): AtelierUniforms {
  return {
    uFloorY: { value: floorY },
    uTime: { value: 0 },
    uSun: { value: 1 },
    uLamps: { value: LAMPS.map((lamp) => new Vector4(lamp.x, lamp.y, lamp.z, lamp.strength)) },
    uSpot: { value: new Vector4(0, 0, 0, 0) },
  };
}

const f = (value: number) => value.toFixed(4);

/**
 * The light of the room at a point (floor-relative) with a normal: shared by every program of the
 * atelier (the room, the paper, the macaw), so that all of it is lit by the same sun.
 */
export const ATELIER_LIGHT_GLSL = /* glsl */ `
  uniform float uSun;
  uniform vec4 uLamps[4];
  uniform vec4 uSpot;
  const vec3 SUN_DIR = vec3(${f(SUN.x)}, ${f(SUN.y)}, ${f(SUN.z)});
  const vec4 SKY_RECT = vec4(${f(SKYLIGHT.x0)}, ${f(SKYLIGHT.x1)}, ${f(SKYLIGHT.z0)}, ${f(SKYLIGHT.z1)});
  const float CEILING = ${f(ROOM.ceiling)};
  const float PANE = ${f(SKYLIGHT.pane)};
  const vec3 SUN_COLOUR = vec3(1.0, 0.8, 0.6);
  const vec3 SKY_COLOUR = vec3(0.62, 0.62, 0.6);
  const vec3 LAMP_COLOUR = vec3(1.0, 0.72, 0.42);
  const vec4 SHADE[12] = vec4[12](${shadeBoxes()
    .map((v) => `vec4(${f(v.x)}, ${f(v.y)}, ${f(v.z)}, 0.0)`)
    .join(", ")});

  // Whether a ray from p towards the sun passes through a box (the tops of the tables).
  float blocked(vec3 p) {
    vec3 inv = 1.0 / SUN_DIR;
    for (int i = 0; i < 6; i++) {
      vec3 lo = SHADE[i * 2].xyz;
      vec3 hi = SHADE[i * 2 + 1].xyz;
      vec3 t0 = (lo - p) * inv;
      vec3 t1 = (hi - p) * inv;
      vec3 tmin = min(t0, t1);
      vec3 tmax = max(t0, t1);
      float near = max(max(tmin.x, tmin.y), tmin.z);
      float far = min(min(tmax.x, tmax.y), tmax.z);
      if (far > max(near, 0.02)) return 1.0;
    }
    return 0.0;
  }

  // How much sun reaches p through the skylight: its opening, softened at the edges, cut by the
  // bars between its panes, and by the tables in the way.
  float sunlit(vec3 p) {
    if (p.y > CEILING - 0.05) return 0.0;
    float t = (CEILING - p.y) / SUN_DIR.y;
    vec2 q = p.xz + SUN_DIR.xz * t;
    float soft = 0.06 + t * 0.012;
    float inside = smoothstep(SKY_RECT.x - soft, SKY_RECT.x + soft, q.x) * (1.0 - smoothstep(SKY_RECT.y - soft, SKY_RECT.y + soft, q.x))
                 * smoothstep(SKY_RECT.z - soft, SKY_RECT.z + soft, q.y) * (1.0 - smoothstep(SKY_RECT.w - soft, SKY_RECT.w + soft, q.y));
    if (inside <= 0.0) return 0.0;
    vec2 cell = abs(fract((q - SKY_RECT.xz) / PANE) - 0.5) * PANE;
    float bars = smoothstep(0.035, 0.035 + soft, min(cell.x, cell.y) - 0.0);
    bars = mix(1.0, bars, 0.85);
    return inside * bars * (1.0 - blocked(p));
  }

  // The sky's own light under the opening: soft, from above, strongest straight under it.
  float skyward(vec3 p) {
    vec2 centre = vec2((SKY_RECT.x + SKY_RECT.y) * 0.5, (SKY_RECT.z + SKY_RECT.w) * 0.5);
    vec2 half_ = vec2((SKY_RECT.y - SKY_RECT.x) * 0.5, (SKY_RECT.w - SKY_RECT.z) * 0.5);
    vec2 d = max(abs(p.xz - centre) - half_, 0.0);
    float rise = CEILING - p.y;
    return 1.0 / (1.0 + dot(d, d) * 0.035 + rise * 0.02);
  }

  // The light at p with the sun there already known (sunlit(p) * uSun): a shader that wants the sun
  // for its own sheen as well works it out once.
  vec3 atelierLightSun(vec3 p, vec3 n, float sun) {
    // The room gives back warm light: more from above than from the floor.
    vec3 light = mix(vec3(0.21, 0.17, 0.135), vec3(0.4, 0.35, 0.29), n.y * 0.5 + 0.5);
    light += SKY_COLOUR * skyward(p) * (0.35 + 0.65 * max(n.y, 0.0)) * 0.7;
    // The patch of sun on the floor gives warm light back to the walls and what stands round it.
    vec2 patchCentre = vec2((SKY_RECT.x + SKY_RECT.y) * 0.5, (SKY_RECT.z + SKY_RECT.w) * 0.5) - SUN_DIR.xz * (CEILING / SUN_DIR.y);
    float bounce = 1.0 / (1.0 + dot(p.xz - patchCentre, p.xz - patchCentre) * 0.02 + p.y * 0.08);
    light += SUN_COLOUR * bounce * 0.22 * uSun * (0.5 + 0.5 * (1.0 - abs(n.y)));
    light += SUN_COLOUR * sun * max(dot(n, SUN_DIR), 0.0) * 3.1;
    // The sunlit floor lights what stands over it from below, a little.
    light += SUN_COLOUR * 0.06 * max(-n.y, 0.0) * uSun;
    for (int i = 0; i < 4; i++) {
      vec3 to = uLamps[i].xyz - p;
      float d = length(to);
      light += LAMP_COLOUR * uLamps[i].w * max(dot(n, to / max(d, 1e-3)), 0.0) * 1.3 / (1.0 + d * d * 1.6);
    }
    // The light that comes up over the piece one stands at: its object, its bench, its sheet's foot.
    if (uSpot.w > 0.002) {
      vec3 to = uSpot.xyz - p;
      float d = length(to);
      float near = max(1.0 - d / 1.7, 0.0);
      light += LAMP_COLOUR * uSpot.w * near * near * (0.25 + 0.75 * max(dot(n, to / max(d, 1e-3)), 0.0));
    }
    return light;
  }

  vec3 atelierLight(vec3 p, vec3 n) {
    return atelierLightSun(p, n, sunlit(p) * uSun);
  }

  // The air of the room: far things a little warmer and paler.
  vec3 airOf(vec3 colour, float distance) {
    float haze = 1.0 - exp(-distance * 0.018);
    return mix(colour, vec3(0.42, 0.34, 0.27), haze * 0.42);
  }
`;

const ROOM_VERTEX = /* glsl */ `
  uniform float uFloorY;
  attribute float tone;
  attribute float ridge;
  varying vec3 vHall;
  varying vec3 vNormalHall;
  varying float vTone;
  varying float vRidge;
  varying vec3 vBase;
  const vec3 PALETTE[${PALETTE.length}] = vec3[${PALETTE.length}](
    ${PALETTE_GLSL}
  );
  void main() {
    vTone = tone;
    // The colour of its tone looked up here, per corner, not per pixel.
    vBase = PALETTE[int(tone + 0.5)];
    vRidge = ridge;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    vNormalHall = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const ROOM_FRAGMENT = /* glsl */ `
  uniform float uFloorY;
  uniform float uTime;
  varying vec3 vHall;
  varying vec3 vNormalHall;
  varying float vTone;
  varying float vRidge;
  varying vec3 vBase;
  ${NOISE_GLSL}
  ${ATELIER_LIGHT_GLSL}

  void main() {
    vec3 n = normalize(vNormalHall) * (gl_FrontFacing ? 1.0 : -1.0);
    int tone = int(vTone + 0.5);
    vec3 base = vBase;
    vec3 p = vHall;
    float shine = 0.0;
    vec3 glow = vec3(0.0);
    if (tone == ${TONE.floor}) {
      // Polished warm concrete in slabs of 1.2 m: fine joints, a mottle, a sheen towards the sun.
      vec2 cell = abs(fract(p.xz / 1.2) - 0.5) * 1.2;
      float joint = 1.0 - smoothstep(0.004, 0.012, min(cell.x, cell.y));
      float mottle = labNoise(vec3(p.x * 0.7, 0.0, p.z * 0.7)) * 0.6 + labNoise(vec3(p.x * 4.0, 1.0, p.z * 4.0)) * 0.4;
      base *= 0.86 + 0.24 * mottle;
      base *= 1.0 - joint * 0.35;
      shine = 0.35;
    } else if (tone == ${TONE.concrete} || tone == ${TONE.plaster}) {
      // Board-formed concrete in panels: joints, the round marks of the ties, a soft mottle.
      vec2 along = abs(n.x) > 0.5 ? p.zy : p.xy;
      vec2 cell = abs(fract(along / vec2(2.4, 1.2)) - 0.5) * vec2(2.4, 1.2);
      float joint = 1.0 - smoothstep(0.006, 0.016, min(cell.x, cell.y));
      vec2 tie = abs(fract(along / vec2(0.6, 0.6)) - 0.5) * 0.6;
      float hole = 1.0 - smoothstep(0.014, 0.022, length(tie));
      float mottle = labNoise(vec3(along * 0.9, 2.0)) * 0.55 + labNoise(vec3(along * 5.0, 3.0)) * 0.45;
      base *= 0.82 + 0.3 * mottle;
      base *= 1.0 - joint * 0.28 - hole * 0.3;
    } else if (tone == ${TONE.wood} || tone == ${TONE.woodDark} || tone == ${TONE.cork}) {
      // Wood: its grain along the piece (ridge says along what), knots of darker growth.
      float grain = labNoise(vec3(vRidge * 1.0, p.y * 40.0 + vRidge * 0.3, 1.5)) * 0.5 + sin(vRidge * 60.0 + labNoise(vec3(p * 3.0)) * 6.0) * 0.25 + 0.5;
      base *= 0.8 + 0.32 * grain;
      shine = 0.18;
    } else if (tone == ${TONE.paper}) {
      base *= 0.95 + 0.06 * labNoise(vec3(p * 18.0));
      shine = 0.04;
    } else if (tone == ${TONE.steel} || tone == ${TONE.charcoal} || tone == ${TONE.ink}) {
      shine = 0.25;
    } else if (tone == ${TONE.brass} || tone == ${TONE.silver}) {
      shine = 0.5;
    } else if (tone == ${TONE.lamp}) {
      glow = base * 1.6;
    }
    float sun = sunlit(p) * uSun;
    vec3 light = atelierLightSun(p, n, sun);
    vec3 world = p + vec3(0.0, uFloorY, 0.0);
    vec3 view = normalize(cameraPosition - world);
    float spec = pow(max(dot(reflect(-SUN_DIR, n), view), 0.0), 24.0) * shine * sun;
    vec3 colour = base * light + SUN_COLOUR * spec * 0.9 + glow;
    colour = airOf(colour, length(cameraPosition - world));
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The room and its furniture: one program, the tone of each vertex choosing its colour and finish. */
export function roomMaterial(shared: AtelierUniforms, side: Side = FrontSide): ShaderMaterial {
  return new ShaderMaterial({ uniforms: { ...shared }, side, vertexShader: ROOM_VERTEX, fragmentShader: ROOM_FRAGMENT });
}

const PAPER_VERTEX = /* glsl */ `
  uniform float uFloorY;
  varying vec3 vHall;
  varying vec3 vNormalHall;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 local = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
    #endif
    vec4 world = modelMatrix * local;
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    vNormalHall = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const PAPER_FRAGMENT = /* glsl */ `
  uniform float uFloorY;
  uniform sampler2D uMap;
  uniform vec3 uTint;
  uniform float uGlow;
  varying vec3 vHall;
  varying vec3 vNormalHall;
  varying vec2 vUv;
  ${NOISE_GLSL}
  ${ATELIER_LIGHT_GLSL}
  void main() {
    vec4 painted = texture2D(uMap, vUv);
    if (painted.a < 0.03) discard;
    vec3 n = normalize(vNormalHall) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 base = painted.rgb * uTint;
    vec3 world = vHall + vec3(0.0, uFloorY, 0.0);
    vec3 colour = base * atelierLight(vHall, n) + base * uGlow;
    colour = airOf(colour, length(cameraPosition - world));
    gl_FragColor = vec4(colour, painted.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Paper with something on it — a page, a study taped to a board, the letters on the far wall —
 * lit by the room's light as everything else. `glow` lifts it a little out of shadow.
 */
export function paperMaterial(shared: AtelierUniforms, map: Texture, options: { tint?: Color; glow?: number; transparent?: boolean; side?: Side } = {}): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...shared, uMap: { value: map }, uTint: { value: options.tint ?? new Color(1, 1, 1) }, uGlow: { value: options.glow ?? 0 } },
    transparent: options.transparent ?? false,
    side: options.side ?? FrontSide,
    vertexShader: PAPER_VERTEX,
    fragmentShader: PAPER_FRAGMENT,
  });
}

/** A point of the room's plan as the shaders and the scene have it, over the floor. */
export const floorPoint = (x: number, y: number, z: number) => new Vector3(x, y, z);
