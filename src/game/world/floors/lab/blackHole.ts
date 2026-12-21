/**
 * The black hole of the Lab's gallery: Rick's own piece (projetos/conceitos/buraco-negro,
 * shaders.js, 15 Nov 2026), its fragment shader as he wrote it — a Schwarzschild ray tracer that
 * bends each ray of light round the hole, an accretion disc with black-body colour, relativistic
 * Doppler and gravitational redshift, the photon ring, and stars the gravity pulls out of place.
 * The comments inside are his, in his language. Only its two ends were changed to run here: Three
 * writes the version, the precision and the output, and the piece's finish (its film curve and its
 * warm grade, from its last pass) is done in the same pass, without its bloom — the panel draws it
 * small, a frame in a few (Showcase.ts), and it has to cost next to nothing.
 *
 * Since 19 Dec 2026 it is in parts, because the black hole a visitor makes at the pit with a line
 * of Python (lab/Hole.ts) is this same disc, lit by the same light: the noise and the colour of a
 * black body, the light of the disc at a point of it, and the film curve are each a piece of
 * GLSL of their own, and the gallery's shader is those pieces put together again — the same
 * arithmetic in the same order, so the same picture. A shader that uses them says how big its
 * disc is (R_IN, R_OUT, T_DISK) and, if it wants less than five, how many octaves of noise
 * (BH_OCTAVES) before it includes them.
 *
 * The noise is worked out at every point of the picture — eight corners of a cell for each of
 * its octaves. That is right for the gallery's small panel and too dear for a disc that fills
 * the hall (the hole of thirty Suns took 3.3 ms of an Intel UHD's frame at 1440 × 810, 20 Dec
 * 2026). A shader may say BH_LATTICE instead (how many cells a side) and give a 3D texture of
 * random numbers, uLattice, that repeats: the same noise — the same cell, the same easing
 * between its corners — read once where the other works out eight numbers.
 */

/** The noise, and the colour of a black body. */
export const BLACK_HOLE_NOISE = /* glsl */ `
#ifndef BH_OCTAVES
#define BH_OCTAVES 5
#endif
// ---------- ruído ----------
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
#ifdef BH_LATTICE
uniform highp sampler3D uLattice;
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  // The middle of a texel is a corner of the cell: the texture's own blend between texels is the mix below.
  // Its one level is named: this is read inside a loop and after an early return, where a level worked out from the neighbours is undefined.
  return textureLod(uLattice, (i + f + 0.5) / BH_LATTICE, 0.0).r;
}
#else
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
#endif
float fbm(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < BH_OCTAVES; i++) { v += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; }
  return v;
}

// ---------- cor de corpo negro (temperatura em K -> RGB linear) ----------
vec3 blackbody(float t) {
  t = clamp(t, 1000.0, 40000.0) / 100.0;
  float r = t <= 66.0 ? 1.0 : clamp(1.292936186 * pow(t - 60.0, -0.1332047592), 0.0, 1.0);
  float g = t <= 66.0 ? clamp(0.3900815788 * log(t) - 0.6318414438, 0.0, 1.0)
                      : clamp(1.129890861 * pow(t - 60.0, -0.0755148492), 0.0, 1.0);
  float b = t >= 66.0 ? 1.0 : (t <= 19.0 ? 0.0 : clamp(0.5432067891 * log(t - 10.0) - 1.19625408914, 0.0, 1.0));
  return pow(vec3(r, g, b), vec3(2.2));
}
`;

/**
 * The light of the disc where a ray crosses its plane: `rh` how far from the middle, `ang` the
 * angle there, `toward` how much of the gas's own direction of travel points at the eye (the
 * orbit's tangent against the ray, reversed). In rgb the light already weighed by how opaque the
 * gas is there, in a that opacity: whoever adds it up along a ray does `col += trans * rgb` and
 * `trans *= 1.0 - a`.
 */
export const BLACK_HOLE_DISC = /* glsl */ `
vec4 discLight(float rh, float ang, float toward, float time) {
  if (rh <= R_IN * 0.9 || rh >= R_OUT) return vec4(0.0);
  // Rotação kepleriana: o gás de dentro gira mais rápido (cisalhamento vira as listras).
  float omega = 2.2 / pow(rh, 1.5);
  float phi = ang - time * omega;
  vec3 q = vec3(cos(phi) * 2.2, sin(phi) * 2.2, rh * 1.3);
  float n = fbm(q + vec3(0.0, 0.0, time * 0.02));
  // Listras finas ao longo da órbita (frequência alta no raio, baixa no ângulo).
  float fine = fbm(vec3(cos(phi) * 6.0, sin(phi) * 6.0, rh * 9.0));
  float edge = smoothstep(R_IN * 0.9, R_IN * 1.25, rh) * (1.0 - smoothstep(R_OUT * 0.5, R_OUT, rh));
  float density = edge * clamp(pow(n * 1.55, 2.2) * (0.25 + 1.1 * fine), 0.0, 1.6);

  // Doppler relativístico + desvio gravitacional para o vermelho.
  float beta = min(sqrt(0.5 / max(rh - 1.0, 0.05)), 0.75);
  float gamma = 1.0 / sqrt(1.0 - beta * beta);
  float doppler = 1.0 / (gamma * (1.0 - beta * toward));
  float g = doppler * sqrt(max(1.0 - 1.0 / rh, 0.0));

  // Perfil de temperatura de disco fino (com torque nulo na ISCO).
  float x = R_IN / rh;
  float temp = T_DISK * pow(x, 0.75) * pow(max(1.0 - sqrt(x), 0.0), 0.25);
  float flux = pow(x, 3.0) * max(1.0 - sqrt(x), 0.0);
  vec3 emit = blackbody(temp * g) * flux * pow(g, 4.0) * 55.0;

  float alpha = clamp(density * 0.85, 0.0, 0.97);
  return vec4(alpha * emit * (0.6 + 0.8 * n), alpha);
}
`;

/** The piece's own finish, without its bloom: the film curve, the warm grade, and the screen's gamma. */
export const BLACK_HOLE_FILM = /* glsl */ `
vec3 bhFilm(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
vec3 bhFinish(vec3 col) {
  col = bhFilm(col * 0.95);
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum), col, 1.35) * vec3(1.04, 0.98, 0.9);
  return pow(max(col, 0.0), vec3(1.0 / 2.2));
}
`;

export const BLACK_HOLE_FRAGMENT = /* glsl */ `
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uCamPos;
uniform float uRoll;
uniform float uFov;
uniform int uSteps;

const float R_IN = 3.0;    // disco começa na ISCO
const float R_OUT = 16.0;
const float T_DISK = 10500.0; // escala de temperatura do disco (K)
${BLACK_HOLE_NOISE}
// ---------- céu: estrelas e uma faixa de Via Láctea, vistos pela direção final do raio ----------
vec3 sky(vec3 d) {
  vec3 c = vec3(0.0);
  for (int l = 0; l < 3; l++) {
    float s = 140.0 * pow(1.9, float(l));
    vec3 p = d * s;
    vec3 id = floor(p);
    vec3 f = fract(p) - 0.5;
    float h = hash13(id + float(l) * 17.0);
    if (h > 0.982) {
      vec3 off = (vec3(hash13(id + 1.0), hash13(id + 2.0), hash13(id + 3.0)) - 0.5) * 0.6;
      float dist = length(f - off);
      float b = smoothstep(0.11, 0.0, dist) * pow(hash13(id + 5.0), 4.0) * 3.0;
      c += b * mix(vec3(1.0, 0.82, 0.62), vec3(0.62, 0.74, 1.0), hash13(id + 7.0));
    }
  }
  vec3 axis = normalize(vec3(0.35, 1.0, 0.25));
  float band = exp(-pow(dot(d, axis), 2.0) * 9.0);
  float dust = fbm(d * 5.0);
  c += band * (0.012 + 0.03 * dust * dust) * vec3(0.85, 0.78, 0.95);
  return c;
}

${BLACK_HOLE_DISC}
${BLACK_HOLE_FILM}
void main() {
  // Câmera olhando para o buraco negro (origem), com giro (roll) em volta do eixo de visão.
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 fwd = normalize(-uCamPos);
  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, fwd);
  float cr = cos(uRoll), sr = sin(uRoll);
  vec3 r2 = cr * right + sr * up;
  vec3 u2 = -sr * right + cr * up;
  float focal = 0.5 / tan(0.5 * uFov);
  vec3 dir = normalize(fwd * focal + uv.x * r2 + uv.y * u2);

  vec3 pos = uCamPos;
  vec3 vel = dir;
  float h2 = dot(cross(pos, vel), cross(pos, vel));

  vec3 col = vec3(0.0);
  float trans = 1.0;
  bool captured = false;

  for (int i = 0; i < 600; i++) {
    if (i >= uSteps) break;
    float r = length(pos);
    float dt = clamp(0.045 * r, 0.015, 1.2);
    vec3 prev = pos;
    vel += -1.5 * h2 * pos / pow(r, 5.0) * dt;
    pos += vel * dt;

    // Cruzou o plano do disco?
    if (prev.y * pos.y < 0.0) {
      vec3 hit = mix(prev, pos, prev.y / (prev.y - pos.y));
      float rh = length(hit.xz);
      if (rh > R_IN * 0.9 && rh < R_OUT) {
        vec3 tangent = normalize(vec3(-hit.z, 0.0, hit.x));
        vec3 toCam = -normalize(vel);
        vec4 light = discLight(rh, atan(hit.z, hit.x), dot(tangent, toCam), uTime);
        col += trans * light.rgb;
        trans *= 1.0 - light.a;
        if (trans < 0.01) break;
      }
    }
    if (r < 1.0) { captured = true; break; }
    if (r > 90.0) break;
  }
  if (!captured) col += trans * sky(normalize(vel));
  gl_FragColor = vec4(bhFinish(col), 1.0);
}
`;

/**
 * How the gallery looks at it: the piece's own camera (main.js: 26 Schwarzschild radii away, 6°
 * over the disc, rolled 14°, a 52° lens), turning round it slowly — degrees of azimuth a second.
 */
export const BLACK_HOLE_VIEW = { distance: 26, tilt: 6, azimuth: -30, roll: -14, fov: 52, turn: 2.2 } as const;
