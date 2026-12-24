import type { QualityTier } from "@/game/quality/profiles";
import { HOLE } from "../plan";

/**
 * The Neural Core as numbers (24 Dec 2026, Rick's brief "MilWeb Neural Core" and its seven pictures):
 * one cloud of points over the Lab's pit that is a brain at rest and can be asked to be something
 * else. Nothing is drawn here: NeuralCore.ts draws from it, the interface chooses by it, tests hold
 * it to what it says.
 *
 * It hangs from the machine's sight (lab/plan.ts, HOLE): the one point the two arms aim at, where
 * the black hole a visitor makes with a line of Python is made. So the camera, the cloud, its fall
 * and the hole's own shader all have the same middle.
 *
 * A shape is measured in the core's own unit: the radius of the round the brain turns in. Its frame
 * is the hall's — y up; +x towards the lifts, where the visitor comes from; -z to the visitor's right.
 */

/** What the core can be asked for, in the order of the arrows. "hole" is not a shape of the cloud: it is what becomes of it (see Fall). */
export const FORMS = ["brain", "dna", "galaxy", "hole", "house", "genesis"] as const;
export type FormId = (typeof FORMS)[number];
/** The shapes the cloud takes. */
export type ShapeId = Exclude<FormId, "hole">;
export const SHAPES = FORMS.filter((form): form is ShapeId => form !== "hole");
/** What it is with nobody asking. */
export const REST_SHAPE: ShapeId = "brain";

export const isForm = (id: unknown): id is FormId => typeof id === "string" && (FORMS as readonly string[]).includes(id);

/** The form so many places after another, round again at the ends. */
export function stepForm(form: FormId, step: number): FormId {
  const count = FORMS.length;
  return FORMS[(((FORMS.indexOf(form) + step) % count) + count) % count]!;
}

/** Where it hangs over the floor, and how many metres of the hall one of its units is. */
export const CORE = { x: HOLE.x, y: HOLE.y, z: HOLE.z, size: 3 } as const;

/**
 * How far to either side of the middle anything of the core ever goes, on its way too (units): inside
 * the arms' fingers as they wait (lab/armPoses.ts, SIGHT_GAP). A test holds the two apart.
 */
export const WIDEST = 1.14;

/** How many points it has, by quality: a budget for the eye. They stand for nothing that is counted anywhere. */
export const POINTS: Readonly<Record<QualityTier, number>> = { low: 12000, medium: 28000, high: 48000 };

/** How many projects have a place in it: the Lab's, in the catalogue's order. */
export const MARKS = 6;

/** The furthest a number of a shape goes (its units): positions are kept as fractions of it. */
export const REACH = 1.4;

/**
 * How a shape stands before the visitor, in radians: `roll` about the line of sight (positive is
 * anticlockwise as they see it), `nod` about the picture's own horizontal (positive brings its top
 * towards them), `yaw` about its own upright; how much of itself it sways, slowly, by itself; and how
 * far over the sight its own middle hangs (units), so that under it there is dark down to the ring.
 */
export interface Stance {
  readonly roll: number;
  readonly nod: number;
  readonly yaw: number;
  readonly sway: number;
  readonly lift: number;
}

/**
 * How a shape is drawn: `solid`, how far it hides its own far side (a surface does, a cloud does
 * not); `glow`, how much of a point's light is added to what is behind it and how much covers it;
 * `dot`, the radius of a point (units); `gain`, how bright it is.
 */
export interface Finish {
  readonly solid: number;
  readonly glow: number;
  readonly dot: number;
  readonly gain: number;
  /** From which of its parts on (shapes.ts) it is drawn in the house's orange, and lit from all round: the brain's cerebellum and stem. None of them, when not given. */
  readonly ember?: number;
}

export const STANCE: Readonly<Record<ShapeId, Stance>> = {
  // Three quarters, nearly from the side: its front on the visitor's left.
  brain: { roll: 0, nod: 0.05, yaw: 0.24, sway: 0.055, lift: 0.12 },
  // Leaning, from the lower left to the upper right.
  dna: { roll: -0.9, nod: 0, yaw: 0.35, sway: 0.16, lift: 0.1 },
  // Seen from over its plane, its right side the higher.
  galaxy: { roll: 0.3, nod: 0.6, yaw: 0.35, sway: 0.09, lift: 0.1 },
  house: { roll: 0, nod: 0.12, yaw: 0.3, sway: 0.05, lift: 0.04 },
  genesis: { roll: 0, nod: 0, yaw: 0.32, sway: 0.09, lift: 0.08 },
};

export const FINISH: Readonly<Record<ShapeId, Finish>> = {
  brain: { solid: 1, glow: 0.3, dot: 0.0037, gain: 2, ember: 2 },
  dna: { solid: 0.6, glow: 0.45, dot: 0.0052, gain: 1 },
  galaxy: { solid: 0, glow: 0.9, dot: 0.0042, gain: 0.74 },
  house: { solid: 0.9, glow: 0.35, dot: 0.0046, gain: 1.15 },
  genesis: { solid: 0.35, glow: 0.7, dot: 0.0041, gain: 0.82 },
};

/** The shapes in which the six projects have their lights, to be picked. */
export const MARKED: readonly ShapeId[] = ["brain", "dna", "galaxy"];
export const marked = (shape: ShapeId): boolean => MARKED.includes(shape);

/** How long one shape takes to become another, and the short dissolve for whoever asked for less movement (seconds). */
export const CHANGE = { seconds: 1.9, hurried: 0.75, calm: 0.32 } as const;

/**
 * The fall into the black hole, in seconds from Python's answer (the brief's timeline): the brightest
 * points close on the middle; a wave undoes the shape from the visitor's right to their left, each
 * point leaving along its orbit; the orbits close as the middle goes dark, and the hole's own shader
 * takes the picture. And the way back, which is the same way.
 */
export const FALL = { gather: 0.3, undone: 1.2, closed: 1.85, back: 1.05 } as const;

/** How far the visitor may turn it by hand up and down (radians), how near and how far they may see it, and how far a finger may slip and still be a tap (pixels). */
export const HAND = { pitch: 0.62, turn: 0.0072, near: 1.42, far: 0.82, slip: 7 } as const;

/**
 * Between two sparks along the surface, with nobody asking (seconds), and how long one takes. And the
 * one that goes to meet whoever comes up to the command post: how near they are when it sets out (the
 * scene's `near`, 0 far to 1 at it: about three metres), how long it runs the surface, how long it is in
 * the air from the foot of the stem, and how long it flares by the post. It ends beside the post, on the
 * visitor's right and a hand over the rail: straight on, their own character would stand before it.
 */
export const SPARK = { least: 4, most: 8, seconds: 1.5, greeting: { near: 0.64, surface: 1.6, flight: 0.75, flare: 0.6, beside: 0.62, over: 0.22 } } as const;
