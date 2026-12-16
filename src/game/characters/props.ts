import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  type Box3,
  type Object3D,
} from "three";
import type { GuideProp } from "@/data/characters";
import type { CharacterAvatar } from "./CharacterAvatar";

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

const BUILD: Readonly<Record<GuideProp, { readonly bone: string; readonly also?: readonly string[]; readonly place: (part: Box3) => Object3D }>> = {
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
