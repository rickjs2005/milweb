import { AdditiveBlending, CustomBlending, FrontSide, Matrix3, NormalBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, Vector3, Vector4 } from "three";
import { LENS } from "../lensing";
import { FALL, REACH, WIDEST } from "./plan";
import { PARTS } from "./shapes";

/**
 * How the Neural Core is drawn. The colours are the brief's — warm ivory, amber, and the house's
 * orange — as the screen shows them: what is written here is what is seen, as with every light of
 * the hall that has no lamp (the hole's points, the Genesis figure). White is kept for a few peaks.
 */

/**
 * The three colours of the points, dim to bright: the brief's #FF671D sunk into the dark, #E0B25F and
 * #FFF1CF — the last two a little warmer than they are written, as the hall's light leaves them.
 */
const COLOURS = /* glsl */ `
  const vec3 EMBER = vec3(0.7, 0.25, 0.06);
  const vec3 AMBER = vec3(0.92, 0.61, 0.31);
  const vec3 IVORY = vec3(1.0, 0.925, 0.79);
  const vec3 ORANGE = vec3(1.0, 0.404, 0.114);
  vec3 warm(float heat) {
    return heat < 0.5 ? mix(EMBER, AMBER, heat * 2.0) : mix(AMBER, IVORY, heat * 2.0 - 1.0);
  }
`;

/** How far out of the straight way between two shapes a point may be drawn by the current (units). */
export const SWAY = 0.46;
/**
 * How a change goes through the points, as parts of it: when the last of them leaves, how much a point
 * may be behind its neighbours, and how long each takes. Together no more than the whole: at the end of
 * a change every point is exactly where the second shape has it, as at the start where the first has.
 */
export const PASSING = { late: 0.36, grain: 0.06, lasts: 0.58 } as const;
/** When the fall reaches a place, in seconds: the visitor's right first (-z), their left last. Shared with the body under the points. */
const WAVE = "(0.12 + 0.8 * clamp(0.5 + 0.52 * p.z, 0.0, 1.0))";

const CLOUD_VERTEX = /* glsl */ `
  uniform mat3 uTurnFrom;
  uniform mat3 uTurnTo;
  // How far over the sight each of the two hangs.
  uniform vec2 uLift;
  uniform float uProgress;
  uniform float uTime;
  uniform float uStill;
  // For each of the two shapes: how far it hides its far side, how much its light is added, a point's radius, its brightness.
  uniform vec4 uFinishFrom;
  uniform vec4 uFinishTo;
  // From which part on each of them is drawn in orange.
  uniform vec2 uEmber;
  uniform float uLitFrom[${PARTS}];
  uniform float uLitTo[${PARTS}];
  uniform float uMetres;
  uniform float uPixels;
  uniform vec2 uDot;
  uniform vec2 uPicture;
  uniform float uShown;
  uniform float uFall;
  uniform mat3 uDisc;
  uniform float uHole;
  uniform vec4 uSpark[3];
  attribute vec4 aFace;
  attribute vec3 aTo;
  attribute vec4 aFaceTo;
  attribute vec4 aSeed;
  varying vec4 vLight;
  varying vec3 vWay;
  varying float vHard;
  ${COLOURS}

  const float REACH = ${REACH.toFixed(4)};
  const float PI = 3.14159265359;
  // The hall's light on the core: from over it, a little to the visitor's left and from their side.
  const vec3 KEY = vec3(0.44, 0.83, 0.34);

  // A direction from its two numbers.
  vec3 unfold(vec2 e) {
    vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
    if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
    return normalize(n);
  }

  // On its way a point is kept from the arms' fingers, to either side of the core.
  vec3 within(vec3 p, float much) {
    float over = abs(p.z) - ${(WIDEST - 0.19).toFixed(2)};
    if (over > 0.0) p.z = mix(p.z, sign(p.z) * (${(WIDEST - 0.19).toFixed(2)} + 0.19 * (1.0 - exp(-over / 0.19))), much);
    return p;
  }

  // How far a point is from the one shape to the other. A wave goes through them, from over the visitor's
  // left to under their right, and each point leaves as it passes: at nought every one is where the one
  // shape has it, and at one where the other has.
  float along(vec3 a, float progress) {
    float late = ${PASSING.late} * clamp(0.5 - 0.34 * a.y - 0.3 * a.z, 0.0, 1.0) + ${PASSING.grain} * aSeed.x;
    return smoothstep(late, late + ${PASSING.lasts}, progress);
  }

  // Between the two it goes with a current that runs round the pit's axis, as the light in the ring does,
  // in sheets that bend together: what was near stays near, and it is drawn out like silk.
  vec3 between(vec3 a, vec3 b, float k) {
    vec3 p = mix(a, b, k);
    float swing = 4.0 * k * (1.0 - k);
    if (swing <= 0.0) return p;
    vec3 middle = 0.5 * (a + b);
    vec3 current = vec3(middle.z, 0.0, -middle.x) * 0.72;
    current += 0.17 * vec3(sin(middle.y * 3.1 + middle.z * 2.3), sin(middle.z * 2.7 + middle.x * 3.3 + 1.3), sin(middle.x * 2.9 + middle.y * 2.1 + 2.1));
    current += normalize(middle + vec3(1e-4)) * ((floor(aSeed.z * 5.0) - 1.4) * 0.05 + (aSeed.w - 0.5) * 0.03);
    current *= min(1.0, length(b - a) * 1.7);
    return within(p + current * min(1.0, ${SWAY.toFixed(2)} / max(length(current), 1e-4)) * swing, min(1.0, swing * 4.0));
  }

  // How far a point is on its way into the hole: undone from the visitor's right to their left, the few brightest first.
  float falling(vec3 p, float fall) {
    float eager = step(0.965, aSeed.w);
    float starts = mix(${WAVE} + 0.05 * aSeed.x, 0.02 * aSeed.x, eager);
    float lasts = mix(0.8 + 0.1 * floor(aSeed.z * 40.0) / 40.0, ${FALL.gather.toFixed(2)} + 0.12, eager);
    return clamp((fall - starts) / lasts, 0.0, 1.0);
  }

  // Where that is: along an orbit that closes on the hole's own disc. It is one of a few dozen, so that
  // they are seen as lines, as what goes round anything is; seen open at first, it leans over into the
  // plane of the disc as it closes; and a point is thrown out along it before it is drawn in.
  vec3 orbit(vec3 p, float s) {
    if (s <= 0.0) return p;
    float eager = step(0.965, aSeed.w);
    float lane = floor(aSeed.z * 40.0) / 40.0;
    float lean = mix(1.12, 0.0, smoothstep(0.1, 0.9, s));
    float c = cos(lean);
    float d = sin(lean);
    mat3 plane = mat3(uDisc[0], c * uDisc[1] + d * uDisc[2], c * uDisc[2] - d * uDisc[1]);
    vec3 q = p * plane;
    float turned = atan(q.z, q.x) + (3.7 + 1.5 * (1.0 - lane)) * pow(s, 1.55);
    float to = uHole * (3.05 + 7.4 * lane + 0.3 * aSeed.y);
    // On the way they gather on so many rings, each at its own distance: that is what draws the lines.
    float ring = 0.28 + 0.86 * lane + 0.012 * (aSeed.y - 0.5);
    float from = mix(length(q.xz), ring, 0.82 * smoothstep(0.0, 0.42, s) * (1.0 - eager));
    float r = mix(from, to, pow(s, 1.9));
    float fallen = s * s * (3.0 - 2.0 * s);
    return within(plane * vec3(cos(turned) * r, q.y * pow(1.0 - fallen, 1.5), sin(turned) * r), min(1.0, s * 12.0));
  }

  void main() {
    vec3 a = uTurnFrom * (position * REACH) + vec3(0.0, uLift.x, 0.0);
    vec3 b = uTurnTo * (aTo * REACH) + vec3(0.0, uLift.y, 0.0);
    float k = along(a, uProgress);
    float swing = 4.0 * k * (1.0 - k);
    vec3 p = between(a, b, k);
    vec3 n = normalize(mix(uTurnFrom * unfold(aFace.xy), uTurnTo * unfold(aFaceTo.xy), k) + vec3(1e-5));
    float light = mix(aFace.z, aFaceTo.z, k);
    vec4 finish = mix(uFinishFrom, uFinishTo, k);
    float partFrom = floor(aFace.w * 127.0 + 0.5);
    float partTo = floor(aFaceTo.w * 127.0 + 0.5);
    float lit = mix(uLitFrom[int(partFrom)], uLitTo[int(partTo)], k);
    float ember = mix(step(uEmber.x, partFrom), step(uEmber.y, partTo), k);
    // At rest nothing of it stands quite still.
    p += n * 0.0042 * sin(uTime * 0.85 + dot(p, vec3(4.0, 3.1, 5.3))) * uStill * (1.0 - swing);

    // A spark near it, on its way along the surface.
    float spark = 0.0;
    for (int i = 0; i < 3; i++) {
      vec3 off = p - uSpark[i].xyz;
      spark += uSpark[i].w * exp(-dot(off, off) * 70.0);
    }

    float s = uFall > 0.0 ? falling(p, uFall) : 0.0;
    float fallen = s * s * (3.0 - 2.0 * s);
    float left = smoothstep(0.0, 0.14, s);
    float rush = sin(PI * s);
    // Where it was a moment ago: some of the points are drawn as the way they have just come.
    float drawnOut = 0.0;
    vec3 before = p;
    if (aSeed.y < 0.34) {
      if (s > 0.0 && s < 1.0) {
        before = orbit(p, max(0.0, s - 0.05));
        drawnOut = smoothstep(0.03, 0.2, s);
      } else if (swing > 0.02) {
        before = between(a, b, along(a, uProgress - 0.028));
        drawnOut = smoothstep(0.05, 0.4, swing);
      }
    }
    p = orbit(p, s);
    light = mix(light, 0.3 + 0.5 * aSeed.x * aSeed.x, left);

    vec4 world = modelMatrix * vec4(p * uMetres, 1.0);
    vec4 seen = viewMatrix * world;
    float solid = finish.x * (1.0 - 0.92 * swing) * (1.0 - left);
    float facing = dot(n, normalize(cameraPosition - world.xyz));
    float front = mix(1.0, smoothstep(0.0, 0.2, facing), solid);
    float key = clamp(0.5 + 0.5 * dot(n, KEY), 0.0, 1.0);
    // A surface is lit from over it, and golden where it turns away: the edges of its folds draw it, and the tops of them are fine and dim.
    float edge = 1.0 - clamp(facing, 0.0, 1.0);
    float shade = mix(1.0, mix((0.34 + 0.66 * key * key) * (0.44 + 1.6 * pow(edge, 1.3)), 0.62 + 0.4 * key, ember), solid);

    float heat = clamp(light * mix(0.92, 0.16 + 0.86 * key, solid) * (0.78 + 0.34 * aSeed.y) * mix(0.72, 1.0, min(lit, 1.0)) - 0.3 * edge * solid + 0.32 * max(lit - 1.0, 0.0) + 0.12 * rush, 0.0, 1.0);
    vec3 colour = mix(warm(heat), mix(ORANGE, AMBER, 0.2 + 0.7 * heat), 0.75 * ember);
    // What is lit by itself, and what a spark passes, goes towards the house's orange and then to its light.
    colour = mix(colour, mix(ORANGE, IVORY, smoothstep(0.7, 1.6, spark)), clamp(spark * 1.2, 0.0, 0.9));
    colour = mix(colour, mix(ORANGE, AMBER, 0.12 + 0.8 * aSeed.x * aSeed.x), 0.86 * left);
    // On a surface what is down a fold goes darker than its share: it is the dark that draws the crests.
    float strength = mix(0.1 + 0.9 * light, smoothstep(0.02, 0.8, light), solid * (1.0 - ember)) * shade * finish.w * lit * front * (1.0 - 0.34 * swing);
    strength += spark * 0.8 * front;
    // All of it closed on a small disc: each gives way to the many (and so they do on the way, where they bunch), and all of them to the hole's own light.
    strength *= (1.0 - 0.34 * rush) * mix(1.0, 0.3, fallen * fallen) * (1.0 - smoothstep(${FALL.undone.toFixed(2)} + 0.1, ${FALL.closed.toFixed(2)} - 0.03, uFall)) * uShown;
    if (strength < 0.004) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vLight = vec4(0.0);
      vWay = vec3(0.0);
      vHard = 0.0;
      return;
    }
    gl_Position = projectionMatrix * seen;
    // Most are fine and a few are not, as the grains of anything are.
    float wide = 2.0 * finish.z * (0.6 + 0.4 * light + 0.75 * aSeed.x * aSeed.x * aSeed.x + 0.7 * min(spark, 1.2) + 0.25 * max(lit - 1.0, 0.0)) * uMetres * uPixels / max(0.2, -seen.z);
    // Smaller than the least a screen draws well, it is that size and dimmer: the shape keeps its light from across the hall.
    float drawn = clamp(wide, uDot.x, uDot.y);
    strength *= min(1.0, (wide * wide) / (drawn * drawn));
    gl_PointSize = drawn + 0.75;
    vHard = drawn / (drawn + 0.75);
    vLight = vec4(colour * min(strength, 1.35), min(strength, 1.0) * (1.0 - finish.y));
    vWay = vec3(0.0);
    if (drawnOut > 0.0) {
      vec4 was = projectionMatrix * viewMatrix * modelMatrix * vec4(before * uMetres, 1.0);
      vec2 moved = (gl_Position.xy / gl_Position.w - was.xy / was.w) * 0.5 * uPicture;
      float far = min(length(moved) * drawnOut, uDot.y * 1.5);
      if (far > drawn * 0.7) {
        // As long as the way it has come, and dimmer for being longer.
        float size = far + drawn + 1.0;
        gl_PointSize = size;
        vWay = vec3(normalize(moved) * vec2(1.0, -1.0), far / size);
        vHard = drawn / size;
        vLight *= mix(1.0, 0.62, clamp(far / 14.0, 0.0, 1.0));
      }
    }
  }
`;

const CLOUD_FRAGMENT = /* glsl */ `
  varying vec4 vLight;
  varying vec3 vWay;
  varying float vHard;
  void main() {
    vec2 c = (gl_PointCoord - 0.5) * 2.0;
    float whole;
    if (vWay.z > 0.0) {
      // Drawn out along the way it has come, its head brighter than its tail.
      float t = dot(c, vWay.xy);
      float off = length(c - vWay.xy * clamp(t, -vWay.z, vWay.z));
      whole = (1.0 - smoothstep(vHard * 0.35, vHard * 1.5, off)) * (0.3 + 0.7 * clamp(0.5 + 0.5 * t / vWay.z, 0.0, 1.0));
    } else {
      // A round point, its edge as soft as a pixel or a little more.
      whole = 1.0 - smoothstep(vHard * 0.52, 1.0, length(c));
    }
    if (whole <= 0.004) discard;
    gl_FragColor = vLight * whole;
  }
`;

/** The cloud: every point's own way from one shape to another, and into the hole. */
export function cloudMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: "neural-cloud",
    uniforms: {
      uTurnFrom: { value: new Matrix3() },
      uTurnTo: { value: new Matrix3() },
      uLift: { value: new Vector2() },
      uProgress: { value: 1 },
      uTime: { value: 0 },
      uStill: { value: 1 },
      uFinishFrom: { value: new Vector4() },
      uFinishTo: { value: new Vector4() },
      uEmber: { value: new Vector2(PARTS, PARTS) },
      uLitFrom: { value: new Float32Array(PARTS).fill(1) },
      uLitTo: { value: new Float32Array(PARTS).fill(1) },
      uMetres: { value: 1 },
      uPixels: { value: 900 },
      uDot: { value: new Vector2(1.15, 14) },
      uPicture: { value: new Vector2(1440, 810) },
      uShown: { value: 1 },
      uFall: { value: 0 },
      uDisc: { value: new Matrix3() },
      uHole: { value: 0.06 },
      uSpark: { value: [new Vector4(), new Vector4(), new Vector4()] },
    },
    vertexShader: CLOUD_VERTEX,
    fragmentShader: CLOUD_FRAGMENT,
    transparent: true,
    depthWrite: false,
    // Its own light, and as much of what is behind it taken away as the shape says.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
  });
}

/**
 * The dark body under a surface's points: it hides their far side, and the hall behind. It is drawn
 * twice. First of everything in the hall, as nothing but how far it is (`of`, the uniforms of the
 * other): so what is behind it — the rock, the costliest of the picture — is never shaded. And over
 * the daylight that falls through the fracture right where the core hangs, in its own dark: the cones
 * of light would otherwise lie on the half of it that stands behind them.
 */
export function bodyMaterial(of?: ShaderMaterial["uniforms"]): ShaderMaterial {
  const mask = of !== undefined;
  const undone = /* glsl */ `
        // The fall undoes it as it undoes the points over it, grain by grain.
        if (uFall > 0.0) {
          vec3 p = vPlace;
          vec3 grain = floor(p * 130.0);
          float speck = fract(sin(dot(grain, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          if (uFall > ${WAVE} + 0.07 * speck) discard;
        }`;
  return new ShaderMaterial({
    name: mask ? "neural-mask" : "neural-body",
    uniforms: of ?? { uTurn: { value: new Matrix3() }, uLift: { value: 0 }, uMetres: { value: 1 }, uShown: { value: 1 }, uFall: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform mat3 uTurn;
      uniform float uLift;
      uniform float uMetres;
      varying vec3 vAt;
      varying vec3 vPlace;
      void main() {
        vPlace = uTurn * position + vec3(0.0, uLift, 0.0);
        vec4 world = modelMatrix * vec4(vPlace * uMetres, 1.0);
        vAt = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uShown;
      uniform float uFall;
      varying vec3 vAt;
      varying vec3 vPlace;
      void main() {${undone}
        ${
          mask
            ? "gl_FragColor = vec4(0.0);"
            : `vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt)));
        float edge = pow(1.0 - abs(dot(n, normalize(cameraPosition - vAt))), 3.0);
        gl_FragColor = vec4(vec3(0.030, 0.021, 0.015) + vec3(0.085, 0.046, 0.018) * edge, uShown);`
        }
      }
    `,
    transparent: !mask,
    colorWrite: !mask,
    depthWrite: mask,
    // A hair further than it is, so that the same body drawn after it is always in front.
    polygonOffset: mask,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 2,
    side: FrontSide,
    blending: NormalBlending,
  });
}

/** The lights of the projects, of the technologies, and the spark: a star each. */
export function starMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: "neural-stars",
    uniforms: { uMetres: { value: 1 }, uPixels: { value: 900 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float uMetres;
      uniform float uPixels;
      uniform float uTime;
      // How bright it is, how large (units), how much of it is the white of its middle.
      attribute vec3 aStar;
      varying vec2 vStar;
      void main() {
        vec4 seen = viewMatrix * modelMatrix * vec4(position * uMetres, 1.0);
        gl_Position = projectionMatrix * seen;
        float beat = 1.0 + 0.09 * sin(uTime * 1.7 + position.z * 9.0 + position.y * 5.0);
        gl_PointSize = aStar.x > 0.003 ? clamp(aStar.y * beat * uMetres * uPixels / max(0.2, -seen.z), 5.0, 150.0) : 0.0;
        if (aStar.x <= 0.003) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vStar = vec2(aStar.x * beat, aStar.z);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vStar;
      void main() {
        vec2 c = (gl_PointCoord - 0.5) * 2.0;
        float r = length(c);
        if (r >= 1.0) discard;
        float gone = 1.0 - smoothstep(0.62, 1.0, r);
        float middle = exp(-r * r * 90.0);
        float halo = exp(-r * 6.4) * 1.25 + exp(-r * r * 7.0) * 0.16;
        // Two fine rays, longer across than up.
        float rays = exp(-abs(c.y) * 54.0) * exp(-abs(c.x) * 4.6) * 0.62 + exp(-abs(c.x) * 62.0) * exp(-abs(c.y) * 8.0) * 0.32;
        vec3 light = vec3(1.0, 0.34, 0.07) * halo + vec3(1.0, 0.56, 0.24) * rays + mix(vec3(1.0, 0.6, 0.28), vec3(1.0, 0.93, 0.8), vStar.y) * middle * 1.6;
        gl_FragColor = vec4(light * vStar.x * gone, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
}

/** Short threads: from a project's place along the surface; and, on the helix, from a technology to what was made with it. */
export function threadMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: "neural-threads",
    uniforms: { uTurn: { value: new Matrix3() }, uLift: { value: 0 }, uMetres: { value: 1 }, uShown: { value: 0 }, uWay: { value: -1 }, uHead: { value: 0 }, uWhole: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform mat3 uTurn;
      uniform float uLift;
      uniform float uMetres;
      uniform float uShown;
      uniform float uWay;
      uniform float uHead;
      uniform float uWhole;
      // How far along its way a node is (0 to 1), which way it is of, and which way it faces.
      attribute vec2 aAlong;
      varying float vGlow;
      void main() {
        vec3 p = uTurn * position + vec3(0.0, uLift, 0.0);
        vec4 world = modelMatrix * vec4(p * uMetres, 1.0);
        gl_Position = projectionMatrix * viewMatrix * world;
        // Lit by its two ends, and by the spark that runs it, with the tail that leaves.
        float ends = exp(-aAlong.x * 9.0) + exp(-(1.0 - aAlong.x) * 9.0);
        float behind = uHead - aAlong.x;
        float run = abs(aAlong.y - uWay) < 0.5 ? step(0.0, behind) * exp(-behind * 5.0) * step(behind, 1.0) : 0.0;
        vGlow = uShown * mix(0.42 * ends + 1.1 * run, 0.75, uWhole);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vGlow;
      void main() {
        gl_FragColor = vec4(vec3(1.0, 0.52, 0.17) * vGlow, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
}

/** The dark round the core: what is behind it goes down a little, so that it is read against it. */
export function veilMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: "neural-veil",
    uniforms: { uShown: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uShown;
      varying vec2 vAt;
      void main() {
        float r = length(vAt);
        float a = uShown * (1.0 - smoothstep(0.15, 1.0, r));
        gl_FragColor = vec4(0.012, 0.009, 0.007, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
  });
}

/** How far the eye is over the plane of the hole's disc, in radians: the fall ends in that plane (lab/lensing.ts). */
export const DISC_TILT = (LENS.tilt * Math.PI) / 180;

/**
 * The hole's disc as the visitor sees it, as three directions of the hall: along its long axis, out
 * of its plane, and into the picture. `right`, `up` and `out` are the camera's own, `roll` how far
 * the disc is turned in the picture (lab/Hole.ts, ROLL).
 */
export function discFrame(right: Vector3, up: Vector3, out: Vector3, roll: number, into: Matrix3): Matrix3 {
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  const along = [right.x * c + up.x * s, right.y * c + up.y * s, right.z * c + up.z * s] as const;
  const high = [up.x * c - right.x * s, up.y * c - right.y * s, up.z * c - right.z * s] as const;
  const [ct, st] = [Math.cos(DISC_TILT), Math.sin(DISC_TILT)];
  const over = [0, 1, 2].map((k) => high[k]! * ct + out.getComponent(k) * st) as [number, number, number];
  const deep = [0, 1, 2].map((k) => out.getComponent(k) * ct - high[k]! * st) as [number, number, number];
  return into.set(along[0], over[0], deep[0], along[1], over[1], deep[1], along[2], over[2], deep[2]);
}
