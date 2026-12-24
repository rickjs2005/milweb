import { BufferAttribute, BufferGeometry, DoubleSide, Group, LessDepth, Matrix4, Mesh, ShaderMaterial, Vector3 } from "three";
import { NOISE_GLSL } from "../lab/shading";
import { seeded } from "./drawings";
import { MACAW, SUN } from "./plan";
import { ATELIER_LIGHT_GLSL, type AtelierUniforms } from "./shading";

/**
 * The macaw over the drawing table (the brief: "a arara é o primeiro experimento"). One bird, one
 * silhouette, in three matters at once: its left wing still pencil lines and hatching on paper, its
 * body folded planes of ivory origami, its right wing and its head carved feathers in vermilion,
 * coral and orange; its tail a line of graphite that comes down to the notebook's page.
 *
 * It is one geometry: feathers (cards of five corners, three triangles) laid in rows on each wing
 * — coverts along the leading edge, secondaries, the long primaries fanned at the tip — the faceted
 * body, the head and its beak, the tail. Every corner knows where it is on the bird from the left
 * wing's tip to the right's (`aGlobal`, 0 to 1): what it is made of is worked out from that and one
 * number, `uStage` — the drawing reaches as far as the stage lets it, then the folded paper, then
 * the feathers. 0 is all drawing, 1 all feathers; at rest it is in between, the three legible at
 * once. The wings move from the shoulders out, each part a little after the one before it.
 */

/** Where along the bird (0 at the left wing's tip, 1 at the right's) each part sits: the tail and head are given their own. */
const GLOBAL = { body: 0.47, head: 0.74, tail: 0.12 } as const;
/** The stage at rest: the three matters legible at once. */
export const STAGE_REST = 0.5;

/**
 * Which of the three matters a point `g` across the bird is in at a stage (the shaders' matterOf,
 * here for the scene and its tests): [drawing, folded paper, feathers], adding to one.
 */
export function matterAt(g: number, stage: number): [number, number, number] {
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const b1 = 1.25 - 1.8 * stage;
  const b2 = 1.5 - 1.8 * stage;
  const origami = smooth(b1 - 0.035, b1 + 0.035, g);
  const feathers = smooth(b2 - 0.035, b2 + 0.035, g);
  return [1 - origami, origami - feathers, feathers];
}

/** The kinds of part, for their colour: coverts, secondaries, primaries, tail, head, body, beak. */
const KIND = { covert: 0, secondary: 1, primary: 2, tail: 3, head: 4, body: 5, beak: 6 } as const;

interface Builder {
  positions: number[];
  bary: number[];
  wing: number[];
  card: number[];
  global: number[];
}

/**
 * One triangle with its barycentric corners and the attributes each corner carries. `hidden` names
 * the corners whose opposite edge is inside a feather and is not drawn as a line: that corner's
 * coordinate is lifted by one on all three corners, so it never comes near nought.
 */
function triangle(into: Builder, a: Vector3, b: Vector3, c: Vector3, attrs: [number[], number[], number[]], global: number, wing: number[], hidden: readonly number[] = []): void {
  const corners = [a, b, c];
  const lift = [0, 1, 2].map((k) => (hidden.includes(k) ? 1 : 0));
  const bary = [
    [1 + lift[0]!, lift[1]!, lift[2]!],
    [lift[0]!, 1 + lift[1]!, lift[2]!],
    [lift[0]!, lift[1]!, 1 + lift[2]!],
  ];
  for (let k = 0; k < 3; k += 1) {
    const p = corners[k]!;
    into.positions.push(p.x, p.y, p.z);
    into.bary.push(...bary[k]!);
    into.wing.push(...wing);
    into.card.push(...attrs[k]!);
    into.global.push(global);
  }
}

/**
 * A feather: a card from `root` along `along` (unit) for `length`, `width` across it in the plane
 * whose normal is `normal`. Five corners: two at the root, two at seven tenths, the point.
 * `card` for each corner: (kind, how far along the feather, across it -1..1, a random number).
 */
function feather(into: Builder, root: Vector3, along: Vector3, normal: Vector3, length: number, width: number, kind: number, random: number, global: number, wing: number[]): void {
  const across = new Vector3().crossVectors(normal, along).normalize();
  const at = (t: number, s: number) => root.clone().addScaledVector(along, length * t).addScaledVector(across, (width / 2) * s);
  const rootL = at(0, -0.7);
  const rootR = at(0, 0.7);
  const midL = at(0.7, -1);
  const midR = at(0.7, 1);
  const tip = at(1, 0);
  const c = (t: number, s: number) => [kind, t, s, random];
  // Only the feather's outline is a line: the diagonal and the cross inside it are not.
  triangle(into, rootL, rootR, midR, [c(0, -0.7), c(0, 0.7), c(0.7, 1)], global, wing, [1]);
  triangle(into, rootL, midR, midL, [c(0, -0.7), c(0.7, 1), c(0.7, -1)], global, wing, [0, 2]);
  triangle(into, midL, midR, tip, [c(0.7, -1), c(0.7, 1), c(1, 0)], global, wing, [2]);
}

/** Corners of a ring round the z axis (the body's and the beak's), seven sides: folds, not a tube. */
function ring(z: number, radius: number, lift: number, sides: number, twist: number, flatten = 0.86): Vector3[] {
  return Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2 + twist;
    return new Vector3(Math.cos(a) * radius, lift + Math.sin(a) * radius * flatten, z);
  });
}

/** The bird's geometry, in its own frame: x to its right, y up its back, z forward (its head). Shoulders at the origin's sides. */
export function macawGeometry(): BufferGeometry {
  const into: Builder = { positions: [], bary: [], wing: [], card: [], global: [] };
  const random = seeded(4242);
  const { wing: span, tail, body } = MACAW;

  // The wings, each in its own plane: spanwise out from the shoulder, chordwise back, lifted by the dihedral.
  for (const side of [-1, 1] as const) {
    const shoulder = new Vector3(side * 0.3, 0.12, 0.25);
    const out = new Vector3(side * Math.cos(MACAW.dihedral), Math.sin(MACAW.dihedral), 0).normalize();
    const back = new Vector3(0, 0, -1);
    const normal = new Vector3().crossVectors(side > 0 ? back : out, side > 0 ? out : back).normalize();
    if (normal.y < 0) normal.negate();
    // The leading edge, swept back towards the tip; the global place along the bird of a point at u.
    const edge = (u: number) => shoulder.clone().addScaledVector(out, span * u).addScaledVector(back, 0.75 * u * u);
    const globalAt = (u: number) => (side < 0 ? 0.42 - u * 0.42 : 0.53 + u * 0.47);
    const wing = (u: number) => [side, u, 0];
    // Coverts: three rows of short feathers along the leading edge, shingled from the edge back.
    for (let row = 0; row < 3; row += 1) {
      const count = 20 - row * 3;
      for (let i = 0; i < count; i += 1) {
        const u = 0.04 + (i / (count - 1)) * (0.62 + row * 0.06);
        const root = edge(u).addScaledVector(back, 0.1 + row * 0.26).addScaledVector(normal, 0.03 - row * 0.008);
        const along = back.clone().addScaledVector(out, 0.22 + u * 0.2).normalize();
        const length = (0.46 + row * 0.18) * (1.12 - u * 0.4) * (0.86 + random() * 0.28);
        along.addScaledVector(out, (random() - 0.5) * 0.12).normalize();
        feather(into, root, along, normal, length, (0.26 + row * 0.04) * (0.85 + random() * 0.3), KIND.covert, random(), globalAt(u), wing(u));
      }
    }
    // Secondaries: long, straight back, the inner half of the wing.
    for (let i = 0; i < 15; i += 1) {
      const u = 0.03 + (i / 14) * 0.55;
      const root = edge(u).addScaledVector(back, 0.18).addScaledVector(normal, -0.005);
      const along = back.clone().addScaledVector(out, 0.1 + u * 0.15).normalize();
      along.addScaledVector(out, (random() - 0.5) * 0.08).normalize();
      feather(into, root, along, normal, (1.45 - u * 0.25) * (0.9 + random() * 0.2), 0.38 * (0.85 + random() * 0.3), KIND.secondary, random(), globalAt(u), wing(u));
    }
    // Primaries: fanned from back to out at the tip, longer towards it, separated like fingers.
    for (let i = 0; i < 11; i += 1) {
      const t = i / 10;
      const u = 0.58 + t * 0.42;
      const root = edge(u).addScaledVector(back, 0.12).addScaledVector(normal, -0.012 + (i % 2) * 0.006);
      const fan = 0.15 + t * 1.15;
      const along = back.clone().multiplyScalar(Math.cos(fan)).addScaledVector(out, Math.sin(fan)).normalize();
      feather(into, root, along, normal, (1.55 + t * 0.8) * (0.92 + random() * 0.16), (0.3 - t * 0.06) * (0.9 + random() * 0.2), KIND.primary, random(), globalAt(u), wing(u));
    }
  }

  // The body: a spindle of folded planes, seven sides a ring, each ring turned against the last.
  const profile: [number, number, number][] = [
    [-body.length * 0.55, 0.07, -0.04],
    [-body.length * 0.32, 0.25, 0.0],
    [-body.length * 0.05, body.girth * 0.75, 0.03],
    [body.length * 0.2, body.girth * 0.72, 0.06],
    [body.length * 0.38, body.girth * 0.5, 0.12],
    [body.length * 0.5, 0.17, 0.16],
  ];
  const rings = profile.map(([z, r, lift], i) => ring(z, r, lift, 7, (i % 2) * (Math.PI / 7)));
  for (let k = 0; k < rings.length - 1; k += 1) {
    const a = rings[k]!;
    const b = rings[k + 1]!;
    for (let i = 0; i < 7; i += 1) {
      const j = (i + 1) % 7;
      const c = [KIND.body, k / (rings.length - 1), 0, random()];
      triangle(into, a[i]!, b[i]!, b[j]!, [c, c, c], GLOBAL.body, [0, 0, 0]);
      triangle(into, a[i]!, b[j]!, a[j]!, [c, c, c], GLOBAL.body, [0, 0, 0]);
    }
  }

  // The head: a faceted round, a little longer than high. Everything of the head is built looking
  // ahead and then turned on the neck to the right of the picture (plan.ts, MACAW.look): in profile.
  const neck = new Vector3(0, 0.18, body.length * 0.5);
  const turn = new Matrix4()
    .makeTranslation(neck.x, neck.y, neck.z)
    .multiply(new Matrix4().makeRotationX(MACAW.nod))
    .multiply(new Matrix4().makeRotationY(MACAW.look))
    .multiply(new Matrix4().makeTranslation(-neck.x, -neck.y, -neck.z));
  const headStart = into.positions.length;
  // A monumental bird's head is read from across the room: larger than life against its body.
  const H = 1.35;
  const headCentre = new Vector3(0, 0.24, body.length * 0.5 + 0.3 * H);
  const radii = new Vector3(0.27 * H, 0.25 * H, 0.33 * H);
  const latitudes = 7;
  const longitudes = 10;
  const head: Vector3[][] = [];
  for (let i = 0; i <= latitudes; i += 1) {
    const phi = (i / latitudes) * Math.PI;
    head.push(
      Array.from({ length: longitudes }, (_, j) => {
        const theta = (j / longitudes) * Math.PI * 2 + (i % 2) * 0.3;
        return new Vector3(Math.sin(phi) * Math.cos(theta) * radii.x, Math.cos(phi) * radii.y, Math.sin(phi) * Math.sin(theta) * radii.z).add(headCentre);
      }),
    );
  }
  // The bare white face round the eye: the front half of the head's sides, between brow and jaw.
  const faceOf = (p: Vector3) => {
    const local = p.clone().sub(headCentre);
    return local.z > radii.z * 0.05 && Math.abs(local.x) > radii.x * 0.3 && local.y > -radii.y * 0.45 && local.y < radii.y * 0.5 ? 1 : 0;
  };
  for (let i = 0; i < latitudes; i += 1) {
    for (let j = 0; j < longitudes; j += 1) {
      const k = (j + 1) % longitudes;
      const tone = random();
      const c = (p: Vector3): number[] => [KIND.head, i / latitudes, 2 + faceOf(p), tone];
      const a = head[i]![j]!;
      const b = head[i + 1]![j]!;
      const d = head[i + 1]![k]!;
      const e = head[i]![k]!;
      triangle(into, a, b, d, [c(a), c(b), c(d)], GLOBAL.head, [0, 0, 0]);
      triangle(into, a, d, e, [c(a), c(d), c(e)], GLOBAL.head, [0, 0, 0]);
    }
  }
  // The eyes: dark, set in the white of the face.
  for (const side of [-1, 1]) {
    const eye = headCentre.clone().add(new Vector3(side * radii.x * 0.86, radii.y * 0.2, radii.z * 0.3));
    const r = 0.05 * H;
    const tips = [new Vector3(r, 0, 0), new Vector3(-r, 0, 0), new Vector3(0, r, 0), new Vector3(0, -r, 0), new Vector3(0, 0, r), new Vector3(0, 0, -r)].map((v) => v.add(eye));
    const faces = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]];
    const ce = [KIND.beak, 1, 0, 0];
    for (const [a, b, d] of faces) triangle(into, tips[a!]!, tips[b!]!, tips[d!]!, [ce, ce, ce], GLOBAL.head, [0, 0, 0]);
  }
  // The beak: a hooked horn, pale at its root and dark at its point, curving forward and down; a black jaw under it.
  const beakBase = headCentre.clone().add(new Vector3(0, -0.06 * H, radii.z * 0.72));
  const beakPath = [0, 0.18, 0.36, 0.54, 0.72, 0.88, 1].map((t) => beakBase.clone().add(new Vector3(0, (0.1 * t - 0.44 * t * t) * H, (0.4 * t - 0.1 * t * t) * H)));
  const beakRings = beakPath.map((centre, i) => ring(0, (0.15 * (1 - i / (beakPath.length - 1)) + 0.01) * H, 0, 6, 0, 1.1).map((p) => p.add(centre)));
  for (let k = 0; k < beakRings.length - 1; k += 1) {
    for (let i = 0; i < 6; i += 1) {
      const j = (i + 1) % 6;
      const c = [KIND.beak, k / (beakRings.length - 1), 0, random()];
      triangle(into, beakRings[k]![i]!, beakRings[k + 1]![i]!, beakRings[k + 1]![j]!, [c, c, c], GLOBAL.head, [0, 0, 0]);
      triangle(into, beakRings[k]![i]!, beakRings[k + 1]![j]!, beakRings[k]![j]!, [c, c, c], GLOBAL.head, [0, 0, 0]);
    }
  }
  const jaw = [
    beakBase.clone().add(new Vector3(-0.09 * H, -0.1 * H, -0.02)),
    beakBase.clone().add(new Vector3(0.09 * H, -0.1 * H, -0.02)),
    beakBase.clone().add(new Vector3(0, -0.22 * H, 0.2 * H)),
    beakBase.clone().add(new Vector3(0, -0.04 * H, 0.16 * H)),
  ];
  const cj = [KIND.beak, 1, 0, 0.5];
  triangle(into, jaw[0]!, jaw[2]!, jaw[1]!, [cj, cj, cj], GLOBAL.head, [0, 0, 0]);
  triangle(into, jaw[0]!, jaw[3]!, jaw[2]!, [cj, cj, cj], GLOBAL.head, [0, 0, 0]);
  triangle(into, jaw[1]!, jaw[2]!, jaw[3]!, [cj, cj, cj], GLOBAL.head, [0, 0, 0]);
  const turned = new Vector3();
  for (let i = headStart; i < into.positions.length; i += 3) {
    turned.set(into.positions[i]!, into.positions[i + 1]!, into.positions[i + 2]!).applyMatrix4(turn);
    into.positions[i] = turned.x;
    into.positions[i + 1] = turned.y;
    into.positions[i + 2] = turned.z;
  }

  // The tail: long feathers, the middle two longest, back and a little down from the body's end.
  const tailRoot = new Vector3(0, 0.0, -body.length * 0.52);
  for (let i = 0; i < 6; i += 1) {
    const spread = (i - 2.5) / 2.5;
    const along = new Vector3(spread * 0.12, -0.34, -1).normalize();
    const length = tail * (1 - Math.abs(spread) * 0.35);
    feather(into, tailRoot.clone().add(new Vector3(spread * 0.1, 0, 0)), along, new Vector3(0, 1, -0.3).normalize(), length, 0.2, KIND.tail, random(), GLOBAL.tail - Math.abs(spread) * 0.02, [0, 0.2, 1]);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(into.positions), 3));
  geometry.setAttribute("aBary", new BufferAttribute(new Float32Array(into.bary), 3));
  geometry.setAttribute("aWing", new BufferAttribute(new Float32Array(into.wing), 3));
  geometry.setAttribute("aCard", new BufferAttribute(new Float32Array(into.card), 4));
  geometry.setAttribute("aGlobal", new BufferAttribute(new Float32Array(into.global), 1));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * How the bird moves, in its own frame: each wing turns about its shoulder, the tip later than the
 * root and further; the feathers' tips stir; the tail sways. `uOpen` lifts the wings a little more
 * (the arrival's first moment, and the drawing given life).
 */
const DEFORM_GLSL = /* glsl */ `
  uniform float uTime;
  uniform float uOpen;
  uniform float uCalm;
  attribute vec3 aWing;
  attribute vec4 aCard;
  vec3 deform(vec3 p) {
    float side = aWing.x;
    if (abs(side) > 0.5) {
      vec3 shoulder = vec3(side * 0.3, 0.12, 0.25);
      vec3 rel = p - shoulder;
      float u = aWing.y;
      float beat = sin(uTime * 1.05 - u * 1.7) * (1.0 - uCalm);
      float angle = side * (beat * 0.07 + uOpen * 0.16) * (0.35 + u);
      float c = cos(angle);
      float s = sin(angle);
      rel = vec3(c * rel.x - s * rel.y, s * rel.x + c * rel.y, rel.z);
      p = shoulder + rel;
      // The feathers' tips stir, each a little after its neighbour.
      p.y += sin(uTime * 2.6 + aCard.w * 18.0) * 0.012 * aCard.y * (0.4 + u) * (1.0 - uCalm);
    }
    if (aCard.x > 2.5 && aCard.x < 3.5) {
      p.x += sin(uTime * 0.8 - aCard.y * 2.2) * 0.05 * aCard.y * (1.0 - uCalm);
    }
    return p;
  }
`;

/** Which of the three matters a corner is in, for a stage: x the drawing, y the folded paper, z the feathers (they add to 1). */
const STAGE_GLSL = /* glsl */ `
  uniform float uStage;
  vec3 matterOf(float g) {
    float b1 = 1.25 - 1.8 * uStage;
    float b2 = 1.5 - 1.8 * uStage;
    float origamiOn = smoothstep(b1 - 0.035, b1 + 0.035, g);
    float feathersOn = smoothstep(b2 - 0.035, b2 + 0.035, g);
    return vec3(1.0 - origamiOn, origamiOn - feathersOn, feathersOn);
  }
`;

const MACAW_VERTEX = /* glsl */ `
  uniform float uFloorY;
  attribute vec3 aBary;
  attribute float aGlobal;
  varying vec3 vHall;
  varying vec3 vBary;
  varying vec4 vCard;
  varying vec3 vMatter;
  varying vec3 vLocal;
  ${DEFORM_GLSL}
  ${STAGE_GLSL}
  void main() {
    vBary = aBary;
    vCard = aCard;
    vMatter = matterOf(aGlobal);
    vec3 p = deform(position);
    vLocal = p;
    // The feathers' own curve: a card rises in its middle once it is a feather, and lies flat as paper or drawing.
    vec4 world = modelMatrix * vec4(p, 1.0);
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const MACAW_FRAGMENT = /* glsl */ `
  uniform float uFloorY;
  uniform float uTime;
  varying vec3 vHall;
  varying vec3 vBary;
  varying vec4 vCard;
  varying vec3 vMatter;
  varying vec3 vLocal;
  ${NOISE_GLSL}
  ${ATELIER_LIGHT_GLSL}

  vec3 featherColour(float kind, float along, float across, float random) {
    vec3 vermilion = vec3(0.86, 0.12, 0.05);
    vec3 coral = vec3(1.0, 0.34, 0.2);
    vec3 orange = vec3(1.0, 0.5, 0.08);
    vec3 yellow = vec3(1.0, 0.74, 0.2);
    vec3 colour;
    if (kind < 0.5) colour = mix(orange, yellow, 0.35 + random * 0.4);
    else if (kind < 1.5) colour = mix(coral, orange, random * 0.6);
    else if (kind < 2.5) colour = mix(vermilion, coral, random * 0.5);
    else if (kind < 3.5) colour = mix(vermilion, vec3(0.1, 0.42, 0.62), smoothstep(0.55, 1.0, along));
    else colour = mix(vermilion, orange, random * 0.5);
    // Darker at the root, lighter towards the point; a shaft down the middle.
    colour *= 0.78 + 0.32 * along;
    colour *= 1.0 - (1.0 - smoothstep(0.02, 0.07, abs(across))) * 0.35 * step(kind, 3.5);
    return colour;
  }

  void main() {
    vec3 dx = dFdx(vHall);
    vec3 dy = dFdy(vHall);
    vec3 n = normalize(cross(dx, dy));
    vec3 world = vHall + vec3(0.0, uFloorY, 0.0);
    vec3 view = normalize(cameraPosition - world);
    if (dot(n, view) < 0.0) n = -n;
    float kind = vCard.x;
    float along = vCard.y;
    float across = vCard.z;
    float wobble = labNoise(vec3(vHall * 9.0));
    // An edge of the drawing, as wide on the screen whatever the distance: a pencil line, a little uneven.
    vec3 width = fwidth(vBary) * (1.1 + wobble * 0.9);
    vec3 edges = smoothstep(width * 0.4, width * 1.4, vBary);
    float line = 1.0 - min(min(edges.x, edges.y), edges.z);
    float rachisWidth = fwidth(across) * 1.2;
    float rachis = (1.0 - smoothstep(rachisWidth * 0.5, rachisWidth * 1.5, abs(across))) * step(kind, 3.5) * step(0.05, along);
    // Hatching where the drawing turns from the light: strokes a few pixels apart, never finer than the screen.
    float stripes = (vLocal.x + vLocal.y * 0.6 + vLocal.z * 0.4) * 9.0;
    float stripeWidth = fwidth(stripes);
    float hatching = (1.0 - smoothstep(0.0, stripeWidth * 1.2, abs(fract(stripes) - 0.5) - 0.5 + stripeWidth)) * smoothstep(0.45, 0.8, labNoise(vec3(vLocal * 2.0)));
    vec3 paper = vec3(0.93, 0.89, 0.8);
    vec3 graphite = vec3(0.16, 0.15, 0.14);

    // The drawing: paper, pencil on it; its points only outlines, open to the air.
    vec3 drawn = mix(paper, graphite, max(line, rachis * 0.55) * 0.92);
    drawn = mix(drawn, graphite, hatching * 0.16);
    float open = step(kind < 0.5 ? 0.6 : 0.64, along) * step(kind, 3.5) * (1.0 - line);
    // Folded paper: the same ivory, lit by its facets, its folds a little darker.
    vec3 folded = vec3(0.92, 0.88, 0.79) * (1.0 - line * 0.22);
    // Feathers.
    vec3 feathers = featherColour(kind, along, across, vCard.w);
    if (kind > 3.5 && kind < 4.5) {
      // The head: red, and the bare white face round the eye, lined with rows of tiny dark feathers.
      feathers = mix(vec3(0.84, 0.1, 0.05), vec3(1.0, 0.42, 0.1), vCard.w * 0.45);
      float face = clamp(across - 2.0, 0.0, 1.0);
      float rows = fract(vLocal.y * 38.0 + vLocal.z * 6.0);
      float rowWidth = fwidth(vLocal.y * 38.0) * 1.5;
      float lines = (1.0 - smoothstep(rowWidth * 0.5, rowWidth * 1.5, abs(rows - 0.5))) * 0.55;
      feathers = mix(feathers, mix(vec3(0.95, 0.93, 0.9), vec3(0.2, 0.17, 0.15), lines), smoothstep(0.4, 0.6, face));
    }
    if (kind > 5.5) {
      // The beak: pale horn at its root, dark at its point; the jaw and the eyes dark.
      vec3 horn = mix(vec3(0.88, 0.82, 0.7), vec3(0.07, 0.065, 0.06), smoothstep(0.55, 0.92, along));
      drawn = graphite * 1.4;
      folded = vec3(0.24, 0.22, 0.2);
      feathers = horn;
    }
    if (vMatter.x > 0.5 && open > 0.5) discard;
    vec3 base = drawn * vMatter.x + folded * vMatter.y + feathers * vMatter.z;
    float sunHere = sunlit(vHall) * uSun;
    vec3 light = atelierLightSun(vHall, n, sunHere);
    // The drawing reads as paper in any light; the folds and feathers are lit as things.
    vec3 lit = base * light * 1.2;
    vec3 colour = mix(lit, base * (0.62 + 0.38 * light), vMatter.x * 0.85);
    float sun = sunHere;
    colour += SUN_COLOUR * pow(max(dot(reflect(-SUN_DIR, n), view), 0.0), 16.0) * 0.12 * sun * (vMatter.y + vMatter.z);
    colour = airOf(colour, length(cameraPosition - world));
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * The bird's shadow on the floor where the sun reaches it: its corners carried down along the
 * sun's direction to the floor. Drawn once a pixel (depth strictly less), so that where its parts
 * overlap the floor is not darkened twice; nothing where the floor has no sun; the drawing's open
 * points cast no shadow.
 */
const SHADOW_VERTEX = /* glsl */ `
  uniform float uFloorY;
  attribute float aGlobal;
  varying vec3 vHall;
  varying vec3 vMatter;
  varying vec4 vCard;
  ${DEFORM_GLSL}
  ${STAGE_GLSL}
  const vec3 SUN_TO = vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)});
  void main() {
    vCard = aCard;
    vMatter = matterOf(aGlobal);
    vec4 world = modelMatrix * vec4(deform(position), 1.0);
    vec3 hall = world.xyz - vec3(0.0, uFloorY, 0.0);
    hall -= SUN_TO * (hall.y / SUN_TO.y);
    hall.y = 0.006;
    vHall = hall;
    gl_Position = projectionMatrix * viewMatrix * vec4(hall + vec3(0.0, uFloorY, 0.0), 1.0);
  }
`;
const SHADOW_FRAGMENT = /* glsl */ `
  varying vec3 vHall;
  varying vec3 vMatter;
  varying vec4 vCard;
  ${ATELIER_LIGHT_GLSL}
  void main() {
    float open = step(0.72, vCard.y) * step(vCard.x, 3.5);
    float casting = 1.0 - vMatter.x * (0.55 + open * 0.45);
    float a = 0.42 * sunlit(vec3(vHall.x, 0.02, vHall.z)) * uSun * casting;
    if (a < 0.01) discard;
    gl_FragColor = vec4(0.07, 0.045, 0.03, a);
  }
`;

/** The bird: its mesh and its shadow, the uniforms that pose it and change its matter. */
export class Macaw {
  readonly root = new Group();
  readonly material: ShaderMaterial;
  readonly shadowMaterial: ShaderMaterial;
  readonly geometry: BufferGeometry;
  /** Where the stage is going (the visitor's hand), where it is, and the wings' lift. */
  private target = STAGE_REST;
  private stage = STAGE_REST;
  private open = 0;
  private openTarget = 0;

  constructor(shared: AtelierUniforms, calm: boolean) {
    this.geometry = macawGeometry();
    const uniforms = { ...shared, uStage: { value: STAGE_REST }, uOpen: { value: 0 }, uCalm: { value: calm ? 1 : 0 } };
    this.material = new ShaderMaterial({ uniforms, side: DoubleSide, vertexShader: MACAW_VERTEX, fragmentShader: MACAW_FRAGMENT });
    this.shadowMaterial = new ShaderMaterial({ uniforms, transparent: true, depthFunc: LessDepth, vertexShader: SHADOW_VERTEX, fragmentShader: SHADOW_FRAGMENT });
    const bird = new Mesh(this.geometry, this.material);
    bird.name = "Atelier:macaw";
    bird.frustumCulled = false;
    bird.matrixAutoUpdate = false;
    bird.matrix.copy(macawFrame());
    this.root.add(bird);
    const shadow = new Mesh(this.geometry, this.shadowMaterial);
    shadow.name = "Atelier:macaw-shadow";
    shadow.frustumCulled = false;
    shadow.matrixAutoUpdate = false;
    shadow.matrix.copy(macawFrame());
    shadow.renderOrder = 2;
    this.root.add(shadow);
  }

  /** The stage the visitor's hand asks for (0 the drawing, 1 the feathers); null lets it go back to rest. */
  setStage(stage: number | null): void {
    this.target = stage === null ? STAGE_REST : Math.min(1, Math.max(0, stage));
  }

  /** The stage as it is now (it eases after the hand). */
  get current(): number {
    return this.stage;
  }

  /** Lifts the wings a little (the arrival, the drawing given life), and lets them down. */
  lift(on: boolean): void {
    this.openTarget = on ? 1 : 0;
  }

  update(delta: number): void {
    const ease = 1 - Math.exp(-delta * 4.5);
    this.stage += (this.target - this.stage) * ease;
    this.open += (this.openTarget - this.open) * (1 - Math.exp(-delta * 2.2));
    this.material.uniforms.uStage!.value = this.stage;
    this.material.uniforms.uOpen!.value = this.open;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.shadowMaterial.dispose();
    this.root.removeFromParent();
  }
}

/** The bird's frame on the floor's plan: where it is, the way it flies, its bank. */
export function macawFrame(): Matrix4 {
  const level = Math.cos(MACAW.climb);
  const forward = new Vector3(Math.sin(MACAW.bearing) * level, Math.sin(MACAW.climb), -Math.cos(MACAW.bearing) * level).normalize();
  const worldUp = new Vector3(0, 1, 0);
  const right = new Vector3().crossVectors(forward, worldUp).normalize();
  const up = new Vector3().crossVectors(right, forward).normalize();
  const m = new Matrix4().makeBasis(right.negate(), up, forward);
  m.setPosition(MACAW.x, MACAW.y, MACAW.z);
  return m;
}
