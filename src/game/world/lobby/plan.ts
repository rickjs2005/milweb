import type { SeatView } from "@/game/camera/seatView";
import type { PlanBox, PlanPoint } from "@/game/staff/navigation";
import { HQ, type Vec3 } from "@/game/world/layout";

/**
 * The reception on the plan (23 Dec 2026, Rick's brief "Recepção 01"): where whoever receives stands,
 * the miniature of the building and the ways to look at it, the line let into the floor from there to
 * the lifts, and how the camera comes in through the doors. The measures are the layout's
 * (hq-layout.json), which the Blender build reads too; what is worked out from them is worked out here,
 * without a scene, so that the tests can hold it.
 */
const { podium, reception, doors, portal, lifts, memorial, lobbyMark } = HQ;
const H = podium.height;

const headingTo = (from: PlanPoint, to: PlanPoint): number => Math.atan2(to.x - from.x, to.z - from.z);

/* ---------------------------------------------------------------- who receives */

/** Where a visitor stands before the miniature: its door is straight ahead of them. */
export const MODEL_STAND = { ...reception.model.stand, heading: -Math.PI / 2 } as const;

/** Her post: at the end of the desk, on the visitors' side of it, turned a little to the doors. */
export const POST = { ...reception.guide.post, heading: headingTo(reception.guide.post, { x: 0, z: doors.z }) } as const;

/** Where she stands to show the miniature: to one side of it, out of the way of whoever looks. */
export const MARK = { ...reception.guide.mark, heading: headingTo(reception.guide.mark, MODEL_STAND) } as const;

/** The floor people walk in the lobby, for whoever crosses it: what is in the way, and the points a way may turn at. */
export const LOBBY_OBSTACLES: readonly PlanBox[] = (() => {
  const { desk, decor, model } = reception;
  const around = (x: number, z: number, half: number): PlanBox => ({ x0: x - half, x1: x + half, z0: z - half, z1: z + half });
  const west = -reception.halfWidth;
  return [
    // The four sides of the room: glass, stone, and the vestibule that stands in it.
    { x0: west - 1, x1: west + memorial.thickness, z0: memorial.farZ, z1: memorial.nearZ },
    { x0: west - 1, x1: west, z0: reception.backZ, z1: 0 },
    { x0: lifts.wallX - 0.09, x1: lifts.wallX + 3, z0: reception.backZ, z1: 0 },
    { x0: west, x1: lifts.wallX, z0: reception.backZ - 1, z1: reception.backZ },
    { x0: west, x1: lifts.wallX, z0: 0, z1: 1 },
    { x0: -portal.halfWidth - 0.18, x1: portal.halfWidth + 0.18, z0: -portal.depth, z1: 0 },
    { x0: -lobbyMark.halfWidth, x1: lobbyMark.halfWidth, z0: reception.backZ, z1: reception.backZ + lobbyMark.proud },
    { x0: -desk.halfWidth, x1: desk.halfWidth, z0: desk.backZ, z1: desk.frontZ },
    { x0: model.x0, x1: model.x1, z0: model.z0, z1: model.z1 },
    ...decor.sofas.map((sofa) => ({
      x0: sofa.x0,
      x1: sofa.x1,
      z0: sofa.back > 0 ? sofa.z0 : sofa.z0 - decor.sofa.backDepth,
      z1: sofa.back > 0 ? sofa.z1 + decor.sofa.backDepth : sofa.z1,
    })),
    decor.table,
    decor.bench,
    memorial.bench,
    ...decor.lamps.map((lamp) => around(lamp.x, lamp.z, 0.1)),
    ...decor.planters.map((planter) => around(planter.x, planter.z, planter.size / 2)),
  ];
})();

export const LOBBY_POINTS: readonly PlanPoint[] = [
  { x: -3.6, z: -10.6 },
  { x: -5.4, z: -11.6 },
  { x: -6.3, z: -9.6 },
  { x: -7.4, z: -12.4 },
  { x: -8.2, z: -7.2 },
  { x: -9.2, z: -11.4 },
  { x: -10.6, z: -12.6 },
  { x: -5.4, z: -7.2 },
  { x: -1.8, z: -8.1 },
];

/* ---------------------------------------------------------------- the miniature */

/** How thick the plate it stands on is, in the building's metres. */
const PLATE = 1.7;
/** The building at a scale of its own on its pedestal, its front to the room. */
export const MODEL = {
  ...reception.model,
  /** The pedestal's top; and, on the plate that lies on it, the plaza of the miniature. */
  top: H + reception.model.height,
  plate: PLATE,
  ground: H + reception.model.height + PLATE / reception.model.scale,
  /** Metres of the room to a metre of the building. */
  unit: 1 / reception.model.scale,
} as const;

/** A point of the building (metres, as its layout has it) where it stands in the miniature. */
export function inMiniature([x, y, z]: Vec3): Vec3 {
  return [MODEL.origin.x + z * MODEL.unit, MODEL.ground + y * MODEL.unit, MODEL.origin.z - x * MODEL.unit];
}

/* ---------------------------------------------------------------- the line in the floor */

/** The panel everybody calls the lifts from, between their two doors; and the plate beside it. */
export const CALL = { ...reception.call, x: lifts.wallX - 0.09, y: H + reception.call.height } as const;
/** Which of the two lifts is on the left of somebody who faces them; the other is on their right. */
export const CABIN_ON_THE_LEFT = lifts.centersZ.indexOf(Math.min(...lifts.centersZ));
/** The lift that answers a call: the nearer to whoever calls. */
export const cabinFor = (at: PlanPoint): number => {
  const far = (z: number) => Math.hypot(at.x - lifts.wallX, at.z - z);
  return lifts.centersZ.reduce((best, z, index) => (far(z) < far(lifts.centersZ[best]!) ? index : best), 0);
};

/**
 * The line: a thin bar of pale metal let into the joints of the floor. It runs from the foot of the
 * miniature straight across the hall to the lifts, and another comes to it from beside the desk. It lies
 * there whether anybody has chosen a floor or not.
 */
export const LINE = {
  z: reception.model.origin.z,
  from: reception.model.x1,
  to: CALL.x,
  desk: { x: -1.8, z: -11.7 },
  width: 0.034,
  /** How far over the stone it lies (metres): the foot that steps on it covers it. */
  proud: 0.004,
  /** Up the pedestal's face, to under the strip; and up the stone between the lifts, to under the button. */
  foot: 0.46,
  rise: reception.call.height - 0.17,
  /** How fast the light goes along it (metres a second), once it has left the miniature. */
  pace: 11,
  /** How long it takes up the miniature's steps, to its door (seconds). */
  steps: 0.5,
} as const;

/** Where a floor was chosen: at the miniature, talking to whoever receives, or at the lifts themselves. */
export type Origin = "model" | "guide" | "call";

/** A turn of the line: a point of the room, and the way the face it lies on looks. */
export interface Turn {
  readonly at: Vec3;
  readonly up: Vec3;
  /** Come to with nothing drawn on the way: the line goes out of sight for a hand's breadth (under the pedestal's edge). */
  readonly unseen?: boolean;
}

const UP: Vec3 = [0, 1, 0];
const WALL: Vec3 = [-1, 0, 0];
const FACE: Vec3 = [1, 0, 0];

/** The line's two beginnings, on the plan. */
const BRANCHES = {
  model: [{ x: LINE.from, z: LINE.z }],
  desk: [LINE.desk, { x: LINE.desk.x, z: LINE.z }],
} as const satisfies Readonly<Record<string, readonly PlanPoint[]>>;

const floorTurn = (p: PlanPoint): Turn => ({ at: [p.x, H, p.z], up: UP });
/** The end of every way: along the hall to the wall, and up it to the button. */
const ending: readonly Turn[] = [
  { at: [LINE.to, H, LINE.z], up: UP },
  { at: [LINE.to, H, LINE.z], up: WALL },
  { at: [LINE.to, H + LINE.rise, LINE.z], up: WALL },
];
/** The start of the way from the miniature: down the face of its pedestal, to the floor in the shade of its edge. */
const beginning: readonly Turn[] = [
  { at: [LINE.from, H + LINE.foot, LINE.z], up: FACE },
  { at: [LINE.from, H + reception.model.plinth, LINE.z], up: FACE },
];
const underTheEdge: Turn = { ...floorTurn({ x: LINE.from - reception.model.inset, z: LINE.z }), unseen: true };

/** What lies in the floor, always: each stretch by itself. */
export const LINE_AT_REST: readonly (readonly Turn[])[] = [
  beginning,
  [underTheEdge, ...ending.slice(0, 1)],
  ending.slice(1),
  BRANCHES.desk.map(floorTurn),
];

/**
 * The way that lights for a floor chosen at a point of the hall: from the miniature, all of it; from
 * anywhere else, from the point of the line that is nearest to where the visitor was, and on to the
 * lifts. Nobody is sent back to the miniature to begin.
 */
export function wayFrom(from: Origin, at: PlanPoint | null): readonly Turn[] {
  if (from === "model" || !at) return [...beginning, underTheEdge, ...ending];
  let best: { far: number; way: readonly Turn[] } | null = null;
  const consider = (p: PlanPoint, rest: readonly PlanPoint[]) => {
    const far = Math.hypot(p.x - at.x, p.z - at.z);
    // A point at the turn itself would make a stretch of no length.
    const points = [p, ...rest.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) > 0.02)];
    if (!best || far < best.far - 1e-6) best = { far, way: [...points.map(floorTurn), ...ending] };
  };
  const clamp = (value: number, a: number, b: number) => Math.min(Math.max(value, Math.min(a, b)), Math.max(a, b));
  // On the hall's own stretch: no nearer the lifts than leaves something to see.
  consider({ x: clamp(at.x, LINE.from, LINE.to - 0.6), z: LINE.z }, []);
  const [start, turn] = BRANCHES.desk;
  consider({ x: start.x, z: clamp(at.z, start.z, turn.z) }, [turn]);
  return best!.way;
}

/** The length of a way, in metres. */
export const lengthOfWay = (way: readonly Turn[]): number =>
  way.slice(1).reduce((sum, turn, index) => sum + Math.hypot(...turn.at.map((value, axis) => value - way[index]!.at[axis]!)), 0);

/* ---------------------------------------------------------------- the camera in the doorway */

/**
 * How the camera comes in. The glass of the lobby does not stop it (the visitor would lose the room
 * behind them), and with nothing to stop it it stayed out there, at its whole distance, for the first
 * eight metres of the walk in: the frames of the doors stood between it and the visitor all that way.
 * So the doorway counts for it as a narrow place does: coming to it the camera draws nearer, goes
 * through the opening with the visitor, and has its distance back once it is inside.
 *   near    how near it comes, passing through the opening
 *   edge    ... and where a jamb or a post of the glass would come between
 *   margin  how far inside the glass it stays, afterwards
 *   begin   how far before the doors it starts to draw near
 *   body    the room the camera itself takes beside the steel of the porch, as the walls have it (RapierCharacterBody)
 *   round   how far before a side of the porch comes between it starts to come round it
 *   step    ... and how far out on the terrace that begins
 */
export const DOORWAY = { near: 2.7, edge: 1.9, margin: 0.32, begin: 2.7, lane: [1.7, 3.4], body: 0.24, round: 1.6, step: 1.6 } as const;

const smooth = (value: number, from: number, to: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** How far the camera may go from `origin` along `direction` (a unit vector) because of the glass and the doorway in it: `max` when they are nothing to it. */
export function doorwayReach(origin: { readonly x: number; readonly y: number; readonly z: number }, direction: { readonly x: number; readonly y: number; readonly z: number }, max: number): number {
  if (origin.y > H + 5 || origin.y < 0) return max;
  const { near, edge, margin, begin, lane, body, round, step } = DOORWAY;
  const plane = -portal.depth;
  const across = portal.halfWidth + 0.18;
  let reach = max;

  // The doors, in the glass at the back of the porch: how far in the visitor is (out is less than nothing), and where the
  // camera's line goes across it. For whoever is in the lobby that is what counts, wherever they stand: gone on to the lifts,
  // the line still comes back through the doors, and would take the camera out behind their posts.
  const depth = plane - origin.z;
  const slant = Math.abs(direction.z);
  const beside = Math.abs(origin.x) >= across;
  const crosses = depth * direction.z > 0 && slant > 1e-4;
  const meets = crosses ? Math.abs(depth) / slant : 0;
  const x = origin.x + direction.x * meets;
  if (crosses && (depth > 0 ? Math.abs(x) < across : !beside)) {
    if (meets - margin < max) {
      const least = near + (edge - near) * smooth(Math.abs(x), doors.leafWidth - 0.3, doors.leafWidth + 0.35);
      reach = Math.min(reach, Math.max(least, meets - margin));
    }
  } else if (!beside && Math.abs(depth) < begin) {
    // On the visitor's own side, with the doors ahead of them: nearer as they come to them, and later the more to one side they look.
    const come = near + Math.abs(depth) * (1 + 3.2 * (1 - Math.min(1, slant / 0.92)));
    const off = smooth(Math.abs(origin.x), lane[0], lane[1]);
    if (come < max) reach = Math.min(reach, come + (max - come) * off);
  }

  // The steel sides of the porch stop the camera, as any wall does. Whoever comes in along one of them would have it cut from
  // the whole distance to less than a metre: it comes round the edge with them instead, before the steel is in between.
  if (!beside && origin.z > plane && origin.z < step && Math.abs(direction.x) > 1e-4) {
    const wall = (portal.halfWidth - Math.sign(direction.x) * origin.x) / Math.abs(direction.x);
    const least = Math.max(0, wall - body / Math.abs(direction.x));
    if (least < max) {
      const z = origin.z + direction.z * wall;
      const clear = smooth(z > 0 ? z : plane - z, body, body + round);
      const come = least + (max - least) * clear;
      reach = Math.min(reach, max - (max - come) * (1 - smooth(origin.z, 0, step)));
    }
  }

  // Beside the porch, the tall glass of the lobby: from inside, its posts stay behind the camera. To the west the wing's rooms
  // are drawn on that glass for whoever is out there (facade/WingGlazing.ts): the camera does not go out through it at all.
  if (origin.z < 0 && (beside || depth > 0) && direction.z > 1e-4 && Math.abs(origin.x) < reception.halfWidth) {
    const glass = -origin.z / direction.z;
    const at = origin.x + direction.x * glass;
    if (glass - margin < max && Math.abs(at) > across) reach = Math.min(reach, Math.max(at < 0 ? 0 : near, glass - margin));
  }
  return reach;
}

/** Whether a camera at this point has come in through the glass: nobody is greeted across it. */
export function cameInside(point: { readonly x: number; readonly z: number }): boolean {
  if (point.z >= 0 || Math.abs(point.x) > lifts.wallX || point.z < reception.backZ) return false;
  return Math.abs(point.x) > portal.halfWidth + 0.18 || point.z < -portal.depth;
}

/* ---------------------------------------------------------------- being seen */

/**
 * When she counts as seen, and when as looked at. The angles are from the middle of the picture
 * (radians), one to begin and a wider one to end, so that a head at the edge of it does not flicker.
 */
export const NOTICE = {
  /** Within this of the middle of the picture, she is what is being looked at ... */
  enter: 0.36,
  /** ... until past this. */
  leave: 0.52,
  /** Within this she is offered to be talked to: turned further from, she is not, though she is still in the picture. */
  offer: 0.4,
  /** From how far (metres) ... and until how far. */
  near: 12.5,
  far: 14.5,
  /** For this long (seconds) before she takes it as meant for her; and gone this long before she lets it go. */
  dwell: 0.5,
  lose: 0.4,
} as const;

/**
 * Looking at somebody from behind one's own character, one's own head is in the way: it stands in the middle of the
 * picture, and so do they. In the lobby the camera then goes a step to one side of the visitor, eased in and out
 * (camera/follow.ts, CameraLocal): their view is not turned, and she comes out from behind them.
 *   within   how near the middle of the view she has to be (radians)
 *   from/to  how far away (metres): nearer than the first, and further than the second, it is not needed
 *   close    from this near, where one would talk to her, the camera also comes nearer: to `cap` metres
 * So for the miniature, come up to: the visitor goes to the left of the picture, and the building has its middle.
 */
export const BESIDE_MODEL = { within: 0.4, from: 1.6, to: 5.6, side: 1.25, cap: 4, raise: 0.2 } as const;
export const BESIDE = { within: 0.34, from: 1.1, to: 11.5, most: 1.35, close: [3.2, 5.2], cap: 3.7 } as const;

/**
 * How far to one side of the visitor the camera has to stand for her to be clear of them (metres; to their right is
 * positive), with the camera `behind` metres behind them. `ahead` is how far in front of them she is, and `right` how
 * far to the right of the way they look. `keep` is the side it is on already: it is only left for one a good deal nearer.
 */
export function stepAside(behind: number, ahead: number, right: number, keep: -1 | 0 | 1 = 0): number {
  const hers = behind + Math.max(0.4, ahead);
  // What has to be between the two in the picture: half of either's width, as each is seen.
  const apart = 0.3 / behind + 0.2 / hers;
  const each = 1 / behind - 1 / hers;
  const toRight = Math.min(BESIDE.most, Math.max(0, (apart - right / hers) / each));
  const toLeft = Math.min(BESIDE.most, Math.max(0, (apart + right / hers) / each));
  const side = keep !== 0 && (keep > 0 ? toRight - toLeft : toLeft - toRight) < 0.5 ? keep : toRight <= toLeft ? 1 : -1;
  return side > 0 ? toRight : -toLeft;
}

/**
 * Close to the miniature the camera also stands a little higher (radians): its strip is read, and the line on the slab
 * over it goes out of the picture, where it would run behind the name of the place. It is added to the visitor's own
 * height of the eye, and gives way as they look up: whoever wants the line has it.
 */
export function raisedOver(pitch: number, far: number): number {
  return pitch + BESIDE_MODEL.raise * smooth(pitch, 0, 0.14) * (1 - smooth(far, 4.2, BESIDE_MODEL.to));
}

/** When the words "talk to Stephany" are offered: near her, and looking at her. Asked to leave somebody be, she offers nothing but to whoever comes right up to her. */
export const INVITE = { near: 3.3, leave: 4.1, quiet: 2.1 } as const;

/**
 * Whether she is being looked at: the face in the useful part of the picture, near the middle of it,
 * for a while, with nothing in between. Fed a few times a second; it does no looking of its own.
 */
export class Attention {
  private held = 0;
  private lost = 0;
  private on = false;

  /** Looked at, for long enough. */
  get noticed(): boolean {
    return this.on;
  }

  /**
   * @param off    how far her face is from the middle of the picture (radians), or null when it is not in it
   * @param distance metres from the visitor
   * @param clear  whether nothing opaque is in between (asked only when the rest holds)
   */
  tick(delta: number, off: number | null, distance: number, clear: () => boolean): boolean {
    const [angle, reach] = this.on ? [NOTICE.leave, NOTICE.far] : [NOTICE.enter, NOTICE.near];
    const seen = off !== null && off < angle && distance < reach && clear();
    if (seen) {
      this.lost = 0;
      this.held += delta;
      if (this.held >= NOTICE.dwell) this.on = true;
    } else {
      this.lost += delta;
      if (!this.on || this.lost >= NOTICE.lose) {
        this.on = false;
        this.held = 0;
      }
    }
    return this.on;
  }

  reset(): void {
    this.held = this.lost = 0;
    this.on = false;
  }
}

/* ---------------------------------------------------------------- the pictures one stops at */

/** The vertical field of view (degrees) that holds `width` metres at `distance` in a picture of this shape. */
const holding = (width: number, distance: number, aspect: number): number => (2 * Math.atan(width / 2 / distance / aspect) * 180) / Math.PI;

/**
 * Talking to her: the camera a few steps from where she stands, she on the right of the picture and the
 * miniature behind her on its left, both over the words at the foot of the screen; on a phone held upright, she
 * alone, over the choices. `showing` turns it to the miniature, which is what she then speaks of.
 */
export function talkingView(her: PlanPoint, aspect: number, showing: boolean): SeatView {
  // Round her from the far side of the line to the miniature: it stays in the picture beside her.
  const back = Math.atan2(her.x - MODEL.origin.x, her.z - MODEL.origin.z);
  if (aspect < 1) {
    // Upright: before her, close, her head high in the picture and the panel with the letters behind her.
    if (!showing) {
      const toward = Math.atan2(0.4 - her.x, -7.4 - her.z);
      return { position: [her.x + Math.sin(toward) * 2.5, H + 1.5, her.z + Math.cos(toward) * 2.5], target: [her.x, H + 0.86, her.z], fov: 50, exact: true };
    }
    // Speaking of the miniature: nearly in line with it, so that it and she both fit a narrow picture, she before it.
    const turn = back - 0.3;
    const eye: Vec3 = [her.x + Math.sin(turn) * 3.5, H + 1.55, her.z + Math.cos(turn) * 3.5];
    const [hers, its] = [headingTo({ x: eye[0], z: eye[2] }, her), headingTo({ x: eye[0], z: eye[2] }, MODEL.origin)];
    const apart = Math.atan2(Math.sin(its - hers), Math.cos(its - hers));
    // The middle of what has to be seen: from her far side to its far side.
    const middle = hers + apart / 2 + Math.sign(apart) * 0.012;
    return { position: eye, target: [eye[0] + Math.sin(middle) * 4, H + 0.75, eye[2] + Math.cos(middle) * 4], fov: Math.min(62, holding(2 * Math.tan(Math.abs(apart) / 2 + 0.095), 1, aspect)), exact: true };
  }
  const low = aspect > 1.95;
  const turn = back - 0.62;
  const distance = 3.7;
  const eye: Vec3 = [her.x + Math.sin(turn) * distance, H + 1.52, her.z + Math.cos(turn) * distance];
  // Between the two of them, a little nearer to whichever is spoken of.
  const lean = showing ? 0.3 : low ? 0.16 : 0.24;
  const aim = { x: her.x + (MODEL.origin.x - her.x) * lean, z: her.z + (MODEL.origin.z - her.z) * lean };
  const far = Math.hypot(aim.x - eye[0], aim.z - eye[2]);
  // Down a little, and the more the taller the picture is: the two of them are in its upper part, clear of the words at
  // its foot, and the slab's own line stays out over its top edge, where the name of the place is.
  const down = low ? 0.14 : 0.22 + Math.max(0, 1.77 - aspect) * 0.16;
  return { position: eye, target: [aim.x, H + 1.52 - far * down, aim.z], fov: Math.min(46, holding(4.7, distance, aspect)), exact: true };
}

/** A screen this low (CSS pixels) is a phone held sideways: the words take nearly half of it (the interface's own rule, max-height: 500px). */
export const LOW_SCREEN = 500;

/**
 * Before the miniature: all of it over the words, a little from one side, so that it has its depth. `accompanied` is with her at
 * its side (MARK): the picture then has both, the building to its left and she whole on its right. `short` is a phone held
 * sideways (LOW_SCREEN): the whole building, and the strip that says its floors, in the upper half that is left.
 */
export function miniatureView(aspect: number, accompanied = false, short = false): SeatView {
  const upright = aspect < 1;
  const { origin, top } = MODEL;
  if (upright) {
    const distance = 4.7;
    return { position: [origin.x + distance, top + 1.5, origin.z + 0.8], target: [origin.x + 0.4, top - 0.86, origin.z], fov: Math.min(64, holding(2.7, distance, aspect)), exact: true };
  }
  const distance = 4.1;
  const across = accompanied ? 0.66 : 0.02;
  if (short) return { position: [origin.x + distance, top + 1.5, origin.z + 1.15], target: [origin.x + 0.35, top - 0.57, origin.z - across], fov: 50, exact: true };
  return {
    position: [origin.x + distance, top + 1.5, origin.z + 1.15],
    target: [origin.x + 0.35, top - 0.02, origin.z - across],
    fov: Math.max(accompanied ? 39 : 37, Math.min(48, holding(accompanied ? 5.2 : 4.4, distance, aspect))),
    exact: true,
  };
}
