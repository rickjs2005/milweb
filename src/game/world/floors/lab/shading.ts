import { Color, FrontSide, ShaderMaterial, Vector4, type Matrix4, type Side } from "three";
import { CAVERN, HOLE, PIT, RING, WORKSHOP } from "./plan";

/**
 * How the cavern is lit, once for everything in it. The room has no baked light of its own and
 * the building's real-time lights are for its people: the rock, the crystals, the floor, the
 * metal and the arms are drawn with one small model in their shaders —
 *   the day that falls through the fracture in the roof, warm white, strongest under it;
 *   the amber the ring of coils throws on what is near it;
 *   the light of the black hole's disc, when a visitor has made one at the pit (lab/Hole.ts);
 *   the work light of the workshop on what is in front of it;
 *   a little of everything else, and the dark the cavern goes into further off.
 * Faces are flat (their normal comes from the screen-space derivatives of the position): the
 * rock is broken, the crystals are cut, the plates are chamfered — nothing here is smooth.
 * Colours are linear; the renderer's tone mapping and output conversion are applied as for every
 * other material, so the hall sits in the same exposure as the rest of the building.
 */

/** The palette of the brief: graphite, steel, ivory, copper and the brand's orange (linear). */
export const LAB_COLOURS = {
  graphite: new Color("#171716"),
  steel: new Color("#484742"),
  ivory: new Color("#e9e3d5"),
  copper: new Color("#b66b42"),
  orange: new Color("#ff4f00"),
  rock: new Color("#2a2520"),
  daylight: new Color("#fff1dc"),
  amber: new Color("#ff8a3a"),
  work: new Color("#ffd9a8"),
} as const;

/** Hash-based value noise and its fractal sum, for rock, plates and streaks. */
export const NOISE_GLSL = /* glsl */ `
  float labHash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float labNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(labHash(i + vec3(0, 0, 0)), labHash(i + vec3(1, 0, 0)), f.x), mix(labHash(i + vec3(0, 1, 0)), labHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(labHash(i + vec3(0, 0, 1)), labHash(i + vec3(1, 0, 1)), f.x), mix(labHash(i + vec3(0, 1, 1)), labHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z
    );
  }
  float labFbm(vec3 p) {
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      sum += amp * labNoise(p);
      p = p * 2.03 + vec3(1.7, 9.2, 3.1);
      amp *= 0.5;
    }
    return sum;
  }
`;

/**
 * The light of the hall at a point with a normal, in the hall's own coordinates (y up from the
 * floor). `uFloorY` is the floor's height in the world; `uCore` how much the ring of coils glows
 * (it flares when the machine is run);
 * `uDay` how much of the fracture's daylight there is (it goes down while a black hole hangs);
 * `uHole` where the black hole made at the pit is, and in w how much of its light there is.
 */
export const LIGHT_GLSL = /* glsl */ `
  uniform float uFloorY;
  uniform float uCore;
  uniform float uDay;
  uniform vec4 uHole;
  const vec3 SLIT_A = vec3(${CAVERN.slit.x.toFixed(2)}, ${CAVERN.slit.y.toFixed(2)}, ${CAVERN.slit.z0.toFixed(2)});
  const vec3 SLIT_B = vec3(${CAVERN.slit.x.toFixed(2)}, ${CAVERN.slit.y.toFixed(2)}, ${CAVERN.slit.z1.toFixed(2)});
  const vec3 CORE_AT = vec3(${PIT.x.toFixed(2)}, ${(RING.y + 0.8).toFixed(2)}, ${PIT.z.toFixed(2)});
  const vec3 WORK_AT = vec3(${((WORKSHOP.x0 + WORKSHOP.x1) / 2).toFixed(2)}, 2.2, ${(WORKSHOP.z - 0.6).toFixed(2)});
  const vec3 DAYLIGHT = vec3(1.0, 0.975, 0.94);
  const vec3 AMBER = vec3(1.0, 0.42, 0.13);
  const vec3 WORKLIGHT = vec3(1.0, 0.74, 0.46);
  const vec3 DISCLIGHT = vec3(1.0, 0.55, 0.2);
  const vec3 CAVE_CENTRE = vec3(${CAVERN.centre.x.toFixed(2)}, 2.0, ${CAVERN.centre.z.toFixed(2)});

  vec3 labLight(vec3 p, vec3 n) {
    // The fracture: the nearest point of its line, the light coming down from it.
    vec3 ab = SLIT_B - SLIT_A;
    float t = clamp(dot(p - SLIT_A, ab) / dot(ab, ab), 0.0, 1.0);
    vec3 slit = SLIT_A + ab * t;
    vec3 toSlit = slit - p;
    float dSlit = length(toSlit);
    vec3 l = toSlit / max(dSlit, 1e-3);
    // Straight under it is the pool of daylight; it opens out as it comes down.
    float under = length(p.xz - vec2(slit.x, slit.z)) / (1.0 + (slit.y - p.y) * 0.06);
    float pool = exp(-under * under * 0.09);
    float day = uDay * (0.15 + 0.85 * max(dot(n, l), 0.0)) * (0.2 + 2.8 * pool) * 21.0 / (8.0 + dSlit * dSlit * 0.12);
    // The amber of the coils, on what faces it.
    vec3 toCore = CORE_AT - p;
    float dCore = length(toCore);
    float amber = (0.2 + 0.8 * max(dot(n, toCore / max(dCore, 1e-3)), 0.0)) * (0.35 + 0.9 * uCore) * 7.0 / (3.0 + dCore * dCore * 0.9);
    // The workshop's light, on what is in front of its glass.
    vec3 toWork = WORK_AT - p;
    float dWork = length(toWork);
    float work = max(dot(n, toWork / max(dWork, 1e-3)), 0.0) * 2.6 / (2.0 + dWork * dWork * 0.35);
    // The disc of the black hole made at the pit, on what faces it: nothing while there is none.
    vec3 toHole = uHole.xyz - p;
    float dHole = length(toHole);
    float disc = uHole.w * (0.22 + 0.78 * max(dot(n, toHole / max(dHole, 1e-3)), 0.0)) * 7.0 / (2.2 + dHole * dHole * 0.2);
    // A little light from everywhere, and the dark the cavern goes into away from the hall.
    float ambient = (0.03 + 0.03 * max(n.y, 0.0)) * (0.45 + 0.55 * uDay);
    float far = exp(-max(length(p - CAVE_CENTRE) - 13.0, 0.0) * 0.08);
    return (DAYLIGHT * day + AMBER * amber + DISCLIGHT * disc + WORKLIGHT * work + vec3(ambient)) * far;
  }
`;

/** The normal of the face being drawn, from the derivatives of the position: every face flat. */
export const FLAT_NORMAL_GLSL = /* glsl */ `
  vec3 labFlatNormal(vec3 p) {
    // From the screen's own derivatives: it always faces the camera, whichever side is drawn.
    return normalize(cross(dFdx(p), dFdy(p)));
  }
`;

/** Uniforms every material of the hall shares (one object, so one update reaches all). */
export interface HallUniforms {
  uFloorY: { value: number };
  uDay: { value: number };
  uCore: { value: number };
  uTime: { value: number };
  /** Where the black hole made at the pit is (y up from the floor), and in w how much of its light is on the hall. */
  uHole: { value: Vector4 };
}

export function hallUniforms(floorY: number): HallUniforms {
  return { uFloorY: { value: floorY }, uDay: { value: 1 }, uCore: { value: 0 }, uTime: { value: 0 }, uHole: { value: new Vector4(HOLE.x, HOLE.y, HOLE.z, 0) } };
}

/**
 * A plain lit surface of the hall: a colour, how much it shines, how much of its own light it has,
 * whether it is cut into facets (`flat`) or keeps its normals (round things: rails, arms). Works
 * for single meshes and instanced ones (an instance's colour tints it).
 */
export function litMaterial(
  shared: HallUniforms,
  options: { colour: Color; shine?: number; glow?: Color; glowStrength?: number; flat?: boolean; side?: Side; grain?: number; joints?: boolean },
): ShaderMaterial {
  const flat = options.flat ?? true;
  const defines: Record<string, string> = {};
  if (flat) defines.LAB_FLAT = "";
  // Concrete cast in boards: a joint every 1.2 m up and every 2.4 m along the face.
  if (options.joints) defines.LAB_JOINTS = "";
  return new ShaderMaterial({
    uniforms: {
      ...shared,
      uColour: { value: options.colour.clone() },
      uShine: { value: options.shine ?? 0.2 },
      uGlow: { value: (options.glow ?? new Color(0, 0, 0)).clone() },
      uGlowStrength: { value: options.glowStrength ?? 0 },
      uGrain: { value: options.grain ?? 0.25 },
    },
    defines,
    side: options.side ?? FrontSide,
    vertexShader: /* glsl */ `
      uniform float uFloorY;
      varying vec3 vHall;
      varying vec3 vNormalHall;
      varying vec3 vTint;
      void main() {
        vec4 local = vec4(position, 1.0);
        vec3 nrm = normal;
        #ifdef USE_INSTANCING
          local = instanceMatrix * local;
          nrm = mat3(instanceMatrix) * nrm;
        #endif
        vTint = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
          vTint = instanceColor;
        #endif
        vec4 world = modelMatrix * local;
        vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
        vNormalHall = normalize(mat3(modelMatrix) * nrm);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColour;
      uniform float uShine;
      uniform vec3 uGlow;
      uniform float uGlowStrength;
      uniform float uGrain;
      uniform float uTime;
      varying vec3 vHall;
      varying vec3 vNormalHall;
      varying vec3 vTint;
      ${NOISE_GLSL}
      ${LIGHT_GLSL}
      ${FLAT_NORMAL_GLSL}
      void main() {
        #ifdef LAB_FLAT
          vec3 n = labFlatNormal(vHall);
        #else
          vec3 n = normalize(vNormalHall) * (gl_FrontFacing ? 1.0 : -1.0);
        #endif
        vec3 view = normalize(cameraPosition - (vHall + vec3(0.0, uFloorY, 0.0)));
        vec3 base = uColour * vTint * (1.0 - uGrain + uGrain * 2.0 * labNoise(vHall * 3.1));
        #ifdef LAB_JOINTS
          float along = abs(n.x) > 0.5 ? vHall.z : vHall.x;
          vec2 board = vec2(fract(along / 2.4), fract(vHall.y / 1.2));
          float joint = 1.0 - smoothstep(0.004, 0.011, min(min(board.x, 1.0 - board.x) * 2.4, min(board.y, 1.0 - board.y) * 1.2));
          // A fine, even grain over the boards, finer than the blotches of the plain material.
          base *= (0.94 + 0.12 * labNoise(vHall * vec3(9.0, 9.0, 9.0))) * (1.0 - joint * 0.42);
        #endif
        vec3 light = labLight(vHall, n);
        // A dull sheen towards the light from above, and an edge where the face turns away.
        vec3 halfway = normalize(view + vec3(0.0, 1.0, 0.0));
        float sheen = pow(max(dot(n, halfway), 0.0), 18.0) * uShine;
        float rim = pow(1.0 - max(dot(n, view), 0.0), 4.0) * uShine * 0.35;
        vec3 colour = base * light + (light * 0.35 + vec3(0.04)) * (sheen + rim) + uGlow * uGlowStrength;
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}


/**
 * What a piece of the machine is made of: the `tone` of each of its vertices. The arms, the coils,
 * the pit's structure and the command post are a few merged geometries drawn with one material
 * (hardwareMaterial), their parts told apart by this.
 */
export const TONE = { ivory: 0, graphite: 1, darkSteel: 2, steel: 3, orange: 4, amber: 5, rubber: 6, copper: 7, lamp: 8 } as const;

const HARDWARE_VERTEX = /* glsl */ `
  uniform float uFloorY;
  #ifdef HW_PARTS
    uniform mat4 uParts[HW_PARTS];
  #endif
  #ifdef HW_COILS
    uniform float uCoil[4];
  #endif
  attribute float tone;
  #ifdef HW_STRUNG
    attribute vec4 fromA;
    attribute vec4 toB;
    attribute vec4 outA;
    attribute vec3 outB;
    attribute float mode;
  #else
    attribute float ridge;
    #ifdef HW_PARTS
      attribute float part;
    #endif
  #endif
  varying vec3 vHall;
  varying vec3 vNormalHall;
  varying float vTone;
  varying vec3 vGrain;
  varying float vRidge;
  varying float vLit;

  void main() {
    vTone = tone;
    vLit = 1.0;
    #ifdef HW_STRUNG
      // Strung between two parts: a hose (a cubic that leaves each end the way its connector
      // points, with a sag) or a piston (straight; its barrel measured from one end, its rod from
      // the other). position is (how far along, the angle round it, its radius).
      mat4 ma = uParts[int(fromA.w + 0.5)];
      mat4 mb = uParts[int(toB.w + 0.5)];
      vec3 pa = (ma * vec4(fromA.xyz, 1.0)).xyz;
      vec3 pb = (mb * vec4(toB.xyz, 1.0)).xyz;
      float span = max(length(pb - pa), 1e-3);
      // The arm's own size (its base's matrix carries it): lengths and radii given along the hose keep it.
      float size = length(ma[0].xyz);
      vec3 c;
      vec3 d;
      float t = position.x;
      if (mode > 0.5) {
        t = mode < 1.5 ? position.x * size / span : 1.0 - position.x * size / span;
        c = mix(pa, pb, t);
        d = pb - pa;
        vRidge = 0.0;
      } else {
        vec3 ca = pa + mat3(ma) * outA.xyz;
        vec3 cb = pb + mat3(mb) * outB;
        float u = 1.0 - t;
        c = u * u * u * pa + 3.0 * u * u * t * ca + 3.0 * u * t * t * cb + t * t * t * pb;
        d = 3.0 * u * u * (ca - pa) + 6.0 * u * t * (cb - ca) + 3.0 * t * t * (pb - cb);
        c.y -= outA.w * size * 4.0 * t * u;
        d.y -= outA.w * size * 4.0 * (1.0 - 2.0 * t);
        vRidge = t * (length(ca - pa) + length(cb - ca) + length(pb - cb)) * 16.0 / size;
      }
      vec3 along = normalize(d);
      // Round it: the frame is taken from the arm's own sideways axis, which no hose runs along.
      vec3 side = normalize(mat3(ma) * vec3(0.0, 0.0, 1.0));
      vec3 nx = normalize(cross(side, along));
      vec3 ny = cross(along, nx);
      vec3 nl = cos(position.y) * nx + sin(position.y) * ny;
      vec4 local = vec4(c + nl * position.z * size, 1.0);
      vGrain = local.xyz;
    #else
      vec4 local = vec4(position, 1.0);
      vec3 nl = normal;
      vGrain = position;
      vRidge = ridge;
      #ifdef HW_PARTS
        mat4 m = uParts[int(part + 0.5)];
        local = m * local;
        nl = mat3(m) * nl;
      #endif
      #ifdef USE_INSTANCING
        local = instanceMatrix * local;
        nl = mat3(instanceMatrix) * nl;
        #ifdef HW_COILS
          vLit = uCoil[gl_InstanceID];
        #endif
      #endif
    #endif
    vec4 world = modelMatrix * local;
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    vNormalHall = normalize(mat3(modelMatrix) * nl);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const HARDWARE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uDim;
  varying vec3 vHall;
  varying vec3 vNormalHall;
  varying float vTone;
  varying vec3 vGrain;
  varying float vRidge;
  varying float vLit;
  ${NOISE_GLSL}
  ${LIGHT_GLSL}
  void main() {
    vec3 n = normalize(vNormalHall) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 view = normalize(cameraPosition - (vHall + vec3(0.0, uFloorY, 0.0)));
    // Satin ivory, unless told otherwise.
    vec3 colour = vec3(0.60, 0.565, 0.50);
    float shine = 0.5;
    float power = 12.0;
    float glow = 0.0;
    if (vTone > 0.5) { colour = vec3(0.030, 0.031, 0.033); shine = 0.45; power = 22.0; }
    if (vTone > 1.5) { colour = vec3(0.050, 0.048, 0.045); shine = 0.9; power = 30.0; }
    if (vTone > 2.5) { colour = vec3(0.30, 0.285, 0.265); shine = 1.5; power = 46.0; }
    if (vTone > 3.5) { colour = vec3(0.90, 0.075, 0.0); shine = 0.3; power = 12.0; glow = 0.12; }
    if (vTone > 4.5) { colour = vec3(1.0, 0.4, 0.09); shine = 0.0; power = 1.0; glow = 1.55; }
    if (vTone > 5.5) { colour = vec3(0.011); shine = 0.3; power = 10.0; glow = 0.0; }
    if (vTone > 6.5) { colour = vec3(0.445, 0.150, 0.056); shine = 1.05; power = 30.0; glow = 0.0; }
    if (vTone > 7.5) { colour = vec3(1.0, 0.33, 0.055); shine = 0.0; power = 1.0; glow = 1.05; }
    bool rubber = vTone > 5.5 && vTone < 6.5;
    bool copper = vTone > 6.5 && vTone < 7.5;
    // Nothing is one flat value: a slow change of roughness over every surface.
    float grain = labNoise(vGrain * 4.3);
    colour *= 0.86 + 0.28 * grain;
    float ridge = 0.5 + 0.5 * cos(vRidge * 6.2831853);
    if (copper) {
      // Wound wire: each strand catches the light along its top and is dark between.
      colour *= 0.2 + 0.52 * ridge;
      shine *= 0.2 + ridge * ridge;
    }
    if (rubber) colour *= 0.6 + 0.8 * ridge;
    vec3 light = labLight(vHall, n);
    vec3 halfway = normalize(view + vec3(0.0, 1.0, 0.0));
    float sheen = pow(max(dot(n, halfway), 0.0), power) * shine * (0.6 + 0.8 * grain);
    float rim = pow(1.0 - max(dot(n, view), 0.0), 4.0) * shine * 0.3;
    vec3 result = colour * light + (light * 0.35 + vec3(0.04)) * (sheen + rim);
    // Its own light: a lamp, a slit, an opening of a coil (brighter as the coil is driven).
    result = mix(result, colour * glow * vLit, step(1.0, glow)) + colour * min(glow, 0.99) * step(glow, 0.99);
    #ifdef HW_COILS
      if (copper) result += vec3(1.0, 0.42, 0.1) * ridge * max(vLit - 0.6, 0.0) * 0.5;
    #endif
    gl_FragColor = vec4(result * uDim, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * The material of the machine's hardware. Plain, it draws a merged geometry (or instances of
 * one) whose vertices say what they are made of (`tone`) and where fine ridges run (`ridge`:
 * the strands of a winding). With `parts`, each vertex also says which rigid part of an arm it
 * belongs to and is put in place by that part's matrix — an arm is one draw, however it is posed.
 * `strung` draws what hangs between two parts: hoses and pistons, worked out in the vertex shader
 * from the same matrices, so that nothing is rebuilt as the arm moves. `coils` lights each of the
 * four instances by its own amount.
 */
export function hardwareMaterial(
  shared: HallUniforms,
  options: { parts?: Matrix4[]; strung?: boolean; coils?: Float32Array; side?: Side } = {},
): ShaderMaterial {
  const defines: Record<string, string | number> = {};
  const uniforms: Record<string, { value: unknown }> = { ...shared, uDim: { value: 1 } };
  if (options.parts) {
    defines.HW_PARTS = options.parts.length;
    uniforms.uParts = { value: options.parts };
  }
  if (options.strung) defines.HW_STRUNG = "";
  if (options.coils) {
    defines.HW_COILS = "";
    uniforms.uCoil = { value: options.coils };
  }
  return new ShaderMaterial({ uniforms, defines, side: options.side ?? FrontSide, vertexShader: HARDWARE_VERTEX, fragmentShader: HARDWARE_FRAGMENT });
}

/**
 * The dark something heavy leaves on the floor under itself: a soft disc, darkest in the middle.
 * For a round of the floor laid flat just over it (its uv from the middle outwards).
 */
export function contactShadowMaterial(strength = 0.62): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uStrength: { value: strength } },
    transparent: true,
    depthWrite: false,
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
        float d = length(vUv - 0.5) * 2.0;
        float a = (1.0 - smoothstep(0.5, 1.0, d)) * uStrength;
        gl_FragColor = vec4(0.0, 0.0, 0.0, a);
      }
    `,
  });
}
