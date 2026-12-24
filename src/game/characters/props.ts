import {
  ConeGeometry,
  Vector3,
  BoxGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
  TorusGeometry,
  type Box3,
  type Object3D,
} from "three";
import type { GuideProp } from "@/data/characters";
import type { CharacterAvatar, FigureFront } from "./CharacterAvatar";

/**
 * What the guides of the departments wear and hold (15 Dec 2026), drawn here and hung on their
 * bones (CharacterAvatar.wear): a tablet or a sketchbook in the hand, headphones or glasses on
 * the head, a badge on the chest. Plain shapes in the building's colours — ink, graphite, the
 * one orange — with the low-poly look of the figures they are on. Each is placed from the box of
 * the part of the body it goes on, so it fits whatever head or hand it is given.
 */

/** The colours, as the figures' (scene-linear values, read as sRGB here for the materials). */
const INK = new Color("#141518");
const GRAPHITE = new Color("#2c2e33");
const SIGNAL = new Color("#ff4f00");
const PAPER = new Color("#ece7de");
/** The apron's canvas, and the stains of paint on it. */
const CANVAS = new Color("#c4b296");
const STAINS = [new Color("#ff5a12"), new Color("#c0392b"), new Color("#2f6f9f"), new Color("#2a2724")];

/**
 * Splashes of paint on a face of cloth (its middle, how wide and tall it is, facing +z): each a blot
 * with drops flung off it and, now and then, a drip run down; never two alike, never in a row.
 */
function stains(group: Group, centre: Vector3, width: number, height: number, seed: number, count = 3): void {
  let state = seed * 9301 + 49297;
  const random = () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
  const disc = (x: number, y: number, rx: number, ry: number, color: Color, lift: number) => {
    const dot = new Mesh(new CylinderGeometry(1, 1, 0.002, 9), finish(color));
    dot.rotation.x = Math.PI / 2;
    dot.scale.set(rx, 1, ry);
    dot.position.set(x, y, centre.z + lift);
    group.add(dot);
  };
  for (let i = 0; i < count; i += 1) {
    const color = STAINS[(seed + i * 2) % STAINS.length]!;
    const x = centre.x + (random() - 0.5) * width * 0.75;
    const y = centre.y + (random() - 0.5) * height * 0.75;
    const size = 0.012 + random() * 0.014;
    // The blot: two overlapping, never round.
    disc(x, y, size * (1 + random() * 0.5), size * (0.7 + random() * 0.4), color, 0.001);
    disc(x + (random() - 0.5) * size, y + (random() - 0.5) * size, size * 0.7, size * 0.55, color, 0.0015);
    // The drops flung off it, one way.
    const away = random() * Math.PI * 2;
    for (let k = 0; k < 3; k += 1) {
      const far = size * (1.6 + k * 0.9 + random() * 0.6);
      const drop = 0.0025 + random() * 0.004;
      disc(x + Math.cos(away + (random() - 0.5) * 0.7) * far, y + Math.sin(away + (random() - 0.5) * 0.7) * far, drop, drop, color, 0.001);
    }
    // Sometimes a drip run down.
    if (random() > 0.5) disc(x + (random() - 0.5) * size * 0.4, y - size * 1.6, size * 0.22, size * 1.3, color, 0.0012);
  }
}

const finish = (color: Color, glow = 0): MeshStandardMaterial =>
  new MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, emissive: glow > 0 ? color : new Color(0), emissiveIntensity: glow, flatShading: true });

/** Which hand holds things: the right one (three.js names the bone "WristR"), with its fingers. */
const HAND = "WristR";
const FINGERS = ["Index", "Middle", "Ring", "Pinky"].flatMap((finger) => [1, 2, 3, 4].map((joint) => `${finger}${joint}R`)).concat(["Thumb1R", "Thumb2R", "Thumb3R"]);

/** A slab held in the hand at the side, upright, its face outwards: a tablet or a sketchbook. */
function heldSlab(hand: Box3, size: { width: number; height: number; depth: number }, faces: readonly MeshStandardMaterial[], band?: MeshStandardMaterial): Object3D {
  const group = new Group();
  const centre = hand.getCenter(hand.min.clone());
  // The hand hangs at the side of the body: away from the body is the side its centre is on.
  const out = Math.sign(centre.x) || -1;
  const slab = new Mesh(new BoxGeometry(size.depth, size.height, size.width), faces as MeshStandardMaterial[]);
  group.add(slab);
  if (band) {
    const strip = new Mesh(new BoxGeometry(size.depth * 1.04, size.height * 0.08, size.width * 1.02), band);
    strip.position.y = size.height * 0.28;
    group.add(strip);
  }
  // Gripped at its lower edge, a little in front of the hand, against the outside of it.
  group.position.set(centre.x + out * (size.depth / 2 + 0.012), centre.y + size.height * 0.32, centre.z + size.width * 0.12);
  group.rotation.z = out * 0.05;
  return group;
}

const BUILD: Readonly<Record<GuideProp, { readonly bone: string; readonly also?: readonly string[]; readonly place: (part: Box3, figure: FigureFront) => Object3D }>> = {
  // A tablet: graphite back and edges, its screen lit in the one colour, facing out.
  tablet: {
    bone: HAND,
    also: FINGERS,
    place: (hand) => {
      const body = finish(GRAPHITE);
      const screen = finish(SIGNAL, 0.9);
      // Box faces: +x, -x, +y, -y, +z, -z. The screen is the face turned away from the body.
      const out = Math.sign(hand.getCenter(hand.min.clone()).x) || -1;
      return heldSlab(hand, { width: 0.19, height: 0.26, depth: 0.012 }, out > 0 ? [screen, body, body, body, body, body] : [body, screen, body, body, body, body]);
    },
  },
  // A sketchbook: black covers, paper edges, an orange band round it.
  sketchbook: {
    bone: HAND,
    also: FINGERS,
    place: (hand) => {
      const cover = finish(INK);
      const edges = finish(PAPER);
      return heldSlab(hand, { width: 0.21, height: 0.28, depth: 0.03 }, [cover, cover, edges, edges, edges, edges], finish(SIGNAL, 0.3));
    },
  },
  // A work apron's skirt: canvas from the waist to the knees, over the dress's flare, a dark tie, a
  // pocket, stains of paint. No vertex of a dress is the hips' alone: its box is of the belly and the
  // thighs with them (Maya's: 0.51 to 1.12 m up); the waist is three quarters of the way up it. The
  // canvas leans out from the waist just as much as the skirt under it needs (Maya's flares 0.22 m out).
  apron: {
    bone: "Hips",
    also: ["Abdomen", "UpperLegL", "UpperLegR"],
    place: (body, figure) => {
      const group = new Group();
      const centre = body.getCenter(body.min.clone());
      const width = Math.min(0.36, (body.max.x - body.min.x) * 0.82);
      const top = body.min.y + (body.max.y - body.min.y) * 0.74;
      const length = Math.min(0.5, (top - body.min.y) * 0.98);
      const waist = figure(top - 0.04, top + 0.02) + 0.018;
      let slope = 0;
      for (let y = top - 0.05; y >= top - length; y -= 0.05) slope = Math.max(slope, (figure(y - 0.05, y) + 0.018 - waist) / (top - y + 0.05));
      const lean = Math.atan(slope);
      const cloth = new Group();
      cloth.position.set(centre.x, top, waist);
      cloth.rotation.x = -lean;
      const canvas = new Mesh(new BoxGeometry(width, length, 0.01), finish(CANVAS));
      canvas.position.y = -length / 2;
      const pocket = new Mesh(new BoxGeometry(width * 0.5, 0.1, 0.006), finish(CANVAS.clone().multiplyScalar(0.86)));
      pocket.position.set(0, -0.16, 0.008);
      cloth.add(canvas, pocket);
      stains(cloth, new Vector3(0, -length * 0.55, 0.006), width, length * 0.6, 3, 3);
      group.add(cloth);
      const tie = new Mesh(new BoxGeometry(width * 1.08, 0.028, 0.03), finish(INK));
      tie.position.set(centre.x, top - 0.012, waist - 0.008);
      group.add(tie);
      return group;
    },
  },
  // The apron's bib, from the waist up over the bust, its straps up over the shoulders; a stain or two.
  bib: {
    bone: "Chest",
    also: ["Torso"],
    place: (chest, figure) => {
      const group = new Group();
      const centre = chest.getCenter(chest.min.clone());
      const width = Math.max(0.19, (chest.max.x - chest.min.x) * 0.9);
      const top = chest.max.y - 0.07;
      // Down to over the top of the skirt: one piece of canvas, from the bust to the knees.
      const bottom = chest.min.y - 0.2;
      const height = top - bottom;
      // Hung flat from the straps, in front of the bust.
      const front = figure(bottom, top) + 0.016;
      const bib = new Mesh(new BoxGeometry(width, height, 0.01), finish(CANVAS));
      bib.position.set(centre.x, bottom + height / 2, front);
      group.add(bib);
      // Each strap from a top corner of the bib up over the shoulder and down the back.
      for (const side of [-1, 1]) {
        const from = new Vector3(centre.x + side * width * 0.4, top, front);
        const to = new Vector3(centre.x + side * width * 0.55, chest.max.y + 0.035, chest.min.z + (chest.max.z - chest.min.z) * 0.35);
        const span = from.distanceTo(to);
        const strap = new Mesh(new BoxGeometry(0.024, span, 0.008), finish(INK));
        strap.position.copy(from).add(to).multiplyScalar(0.5);
        strap.rotation.x = -Math.atan2(to.z - from.z, to.y - from.y);
        strap.rotation.z = -Math.atan2(to.x - from.x, to.y - from.y);
        group.add(strap);
      }
      stains(group, new Vector3(centre.x, bottom + height * 0.55, front + 0.006), width, height * 0.6, 7, 2);
      return group;
    },
  },
  // A pencil behind the right ear, the orange of the room's line, its point sharpened.
  pencil: {
    bone: "Head",
    place: (head) => {
      const group = new Group();
      const centre = head.getCenter(head.min.clone());
      const half = (head.max.x - head.min.x) / 2;
      const tall = head.max.y - head.min.y;
      const body = new Mesh(new CylinderGeometry(0.0055, 0.0055, 0.15, 6), finish(SIGNAL, 0.15));
      const point = new Mesh(new ConeGeometry(0.0055, 0.022, 6), finish(new Color("#d9b58a")));
      point.position.y = 0.086;
      const pencil = new Group();
      pencil.add(body, point);
      // Facing +z, the right ear is on -x; the pencil lies along the head, its point forward.
      pencil.rotation.set(Math.PI / 2 - 0.35, 0, 0.12);
      pencil.position.set(centre.x - half * 1.02, head.min.y + tall * 0.52, centre.z - (head.max.z - head.min.z) * 0.08);
      group.add(pencil);
      return group;
    },
  },
  // A badge on a lanyard: an orange card on the left of the chest.
  badge: {
    bone: "Chest",
    place: (chest) => {
      const group = new Group();
      const centre = chest.getCenter(chest.min.clone());
      const card = new Mesh(new BoxGeometry(0.055, 0.075, 0.006), finish(SIGNAL, 0.35));
      card.position.set(centre.x + (chest.max.x - chest.min.x) * 0.2, centre.y - (chest.max.y - chest.min.y) * 0.08, chest.max.z + 0.006);
      group.add(card);
      return group;
    },
  },
  // Headphones: a band over the top of the head, a cup over each ear, the cups ringed in orange.
  headphones: {
    bone: "Head",
    place: (head) => {
      const group = new Group();
      const centre = head.getCenter(head.min.clone());
      const half = (head.max.x - head.min.x) / 2;
      const tall = head.max.y - head.min.y;
      const ears = centre.y - tall * 0.08;
      const reach = half * 1.04;
      const band = new Mesh(new TorusGeometry(reach, 0.016, 6, 18, Math.PI), finish(INK));
      band.position.set(centre.x, ears, centre.z - (head.max.z - head.min.z) * 0.06);
      group.add(band);
      for (const side of [-1, 1]) {
        const cup = new Mesh(new CylinderGeometry(0.05, 0.05, 0.035, 12), finish(INK));
        cup.rotation.z = Math.PI / 2;
        cup.position.set(centre.x + side * (reach + 0.004), ears, band.position.z);
        group.add(cup);
        const rim = new Mesh(new TorusGeometry(0.05, 0.007, 6, 16), finish(SIGNAL, 0.6));
        rim.rotation.y = Math.PI / 2;
        rim.position.set(centre.x + side * (reach + 0.022), ears, band.position.z);
        group.add(rim);
      }
      return group;
    },
  },
  // The editor's own: closed cups in the one orange, a pale square on each, and the band padded — seen across the room.
  headset: {
    bone: "Head",
    place: (head) => {
      const group = new Group();
      const centre = head.getCenter(head.min.clone());
      const half = (head.max.x - head.min.x) / 2;
      const tall = head.max.y - head.min.y;
      const ears = centre.y - tall * 0.08;
      const reach = half * 1.05;
      const z = centre.z - (head.max.z - head.min.z) * 0.06;
      const band = new Mesh(new TorusGeometry(reach, 0.021, 6, 14, Math.PI), finish(SIGNAL, 0.12));
      band.position.set(centre.x, ears, z);
      group.add(band);
      for (const side of [-1, 1]) {
        const pad = new Mesh(new CylinderGeometry(0.056, 0.056, 0.026, 10), finish(INK));
        pad.rotation.z = Math.PI / 2;
        pad.position.set(centre.x + side * (reach - 0.004), ears, z);
        const cup = new Mesh(new CylinderGeometry(0.05, 0.062, 0.04, 10), finish(SIGNAL, 0.12));
        cup.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        cup.position.set(centre.x + side * (reach + 0.028), ears, z);
        const mark = new Mesh(new BoxGeometry(0.004, 0.03, 0.03), finish(PAPER));
        mark.position.set(centre.x + side * (reach + 0.049), ears, z);
        group.add(pad, cup, mark);
      }
      return group;
    },
  },
  // Reading glasses, for whoever receives in the lobby and is looked at from close: two rounded frames, level,
  // a bridge, and the two arms back to the ears.
  spectacles: {
    bone: "Head",
    place: (head) => {
      const group = new Group();
      const centre = head.getCenter(head.min.clone());
      const half = (head.max.x - head.min.x) / 2;
      const tall = head.max.y - head.min.y;
      const deep = head.max.z - head.min.z;
      const eyes = head.min.y + tall * 0.47;
      const front = head.max.z + 0.005;
      const frame = finish(INK);
      const [w, h, r] = [half * 0.33, tall * 0.075, tall * 0.045];
      const outline = (grow: number, path: Shape | Path) => {
        const [a, b, c] = [w + grow, h + grow, r + grow];
        path.moveTo(-a + c, -b);
        path.lineTo(a - c, -b);
        path.quadraticCurveTo(a, -b, a, -b + c);
        path.lineTo(a, b - c);
        path.quadraticCurveTo(a, b, a - c, b);
        path.lineTo(-a + c, b);
        path.quadraticCurveTo(-a, b, -a, b - c);
        path.lineTo(-a, -b + c);
        path.quadraticCurveTo(-a, -b, -a + c, -b);
        return path;
      };
      const rim = outline(0.0036, new Shape()) as Shape;
      rim.holes.push(outline(-0.0012, new Path()) as Path);
      for (const side of [-1, 1]) {
        const lens = new Mesh(new ExtrudeGeometry(rim, { depth: 0.005, bevelEnabled: false, curveSegments: 5 }), frame);
        lens.position.set(centre.x + side * half * 0.42, eyes, front);
        // Each turned a little back, as a face is.
        lens.rotation.y = side * 0.16;
        group.add(lens);
        const arm = new Mesh(new BoxGeometry(0.004, 0.0055, deep * 0.46), frame);
        arm.position.set(centre.x + side * half * 0.86, eyes + h * 0.5, front - deep * 0.235);
        group.add(arm);
        const hinge = new Mesh(new BoxGeometry(half * 0.14, 0.0055, 0.005), frame);
        hinge.position.set(centre.x + side * half * 0.8, eyes + h * 0.5, front - 0.002);
        group.add(hinge);
      }
      const bridge = new Mesh(new BoxGeometry(half * 0.2, 0.005, 0.005), frame);
      bridge.position.set(centre.x, eyes + h * 0.35, front + 0.003);
      group.add(bridge);
      return group;
    },
  },
  // Glasses: two lenses framed in black, a bridge between them, on the front of the face.
  glasses: {
    bone: "Head",
    place: (head) => {
      const group = new Group();
      const centre = head.getCenter(head.min.clone());
      const half = (head.max.x - head.min.x) / 2;
      const tall = head.max.y - head.min.y;
      const eyes = head.min.y + tall * 0.47;
      const front = head.max.z + 0.004;
      const frame = finish(INK);
      for (const side of [-1, 1]) {
        const lens = new Mesh(new TorusGeometry(0.03, 0.005, 4, 4), frame);
        // Four sides: a squared lens.
        lens.rotation.z = Math.PI / 4;
        lens.scale.set(1.25, 0.9, 1);
        lens.position.set(centre.x + side * half * 0.36, eyes, front);
        group.add(lens);
        const arm = new Mesh(new BoxGeometry(0.006, 0.006, (head.max.z - head.min.z) * 0.45), frame);
        arm.position.set(centre.x + side * half * 0.98, eyes + 0.005, front - (head.max.z - head.min.z) * 0.225);
        group.add(arm);
      }
      const bridge = new Mesh(new BoxGeometry(half * 0.24, 0.006, 0.006), frame);
      bridge.position.set(centre.x, eyes + 0.008, front);
      group.add(bridge);
      return group;
    },
  },
};

/**
 * Puts a guide's things on it. Call with the character standing in its idle, before a heading is
 * set. @returns the props that found no bone to go on (none, for the figures the packer makes)
 */
export function dress(avatar: CharacterAvatar, props: readonly GuideProp[]): GuideProp[] {
  return props.filter((prop) => !avatar.wear(BUILD[prop].bone, BUILD[prop].place, BUILD[prop].also));
}
