/**
 * How the people who work on a floor get about it (16 Dec 2026). They walk the floor's open
 * ground, never through a wall, a desk, a fin or a chair: a way between two points is a straight
 * line that keeps a body's width clear of everything, and a way that has to go round something
 * goes by the floor's corners of open ground (its waypoints) and by the places where people work.
 *
 * It is worked out once, when the floor comes: which of those points sees which (a visibility
 * graph), on the plan. A route is then the shortest way through it, from wherever somebody stands
 * to wherever they are going. No physics, no navigation mesh: the floors are rooms with a few
 * things standing in them, and this is all they need.
 */

export interface PlanPoint {
  readonly x: number;
  readonly z: number;
}

/** Something a body walks round, on the plan (metres). */
export interface PlanBox {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

/** A round hole in the floor, or a round thing on it, a body walks round (metres): the Lab's pit, to its railing. */
export interface PlanDisc {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

/** How far from anything the middle of a walking body keeps (metres): about a shoulder's width, halved. */
export const BODY_CLEARANCE = 0.26;

/** How far a way keeps from somebody standing on the floor, when it is asked to go round them (metres): they are passed, not brushed. */
export const PASSING = 1.25;

/** True when the straight line from a to b keeps `clear` from the box (the box grown by it, against the segment). */
export function segmentClear(a: PlanPoint, b: PlanPoint, box: PlanBox, clear = BODY_CLEARANCE): boolean {
  const x0 = box.x0 - clear;
  const x1 = box.x1 + clear;
  const z0 = box.z0 - clear;
  const z1 = box.z1 + clear;
  // Slabs: the part of the segment inside the grown box, if any.
  let enter = 0;
  let leave = 1;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  for (const [start, delta, low, high] of [
    [a.x, dx, x0, x1],
    [a.z, dz, z0, z1],
  ] as const) {
    if (Math.abs(delta) < 1e-9) {
      if (start <= low || start >= high) return true;
      continue;
    }
    let t0 = (low - start) / delta;
    let t1 = (high - start) / delta;
    if (t0 > t1) [t0, t1] = [t1, t0];
    enter = Math.max(enter, t0);
    leave = Math.min(leave, t1);
    if (enter >= leave) return true;
  }
  return false;
}

/** True when a point keeps `clear` from the box. */
export function pointClear(p: PlanPoint, box: PlanBox, clear = BODY_CLEARANCE): boolean {
  return p.x <= box.x0 - clear || p.x >= box.x1 + clear || p.z <= box.z0 - clear || p.z >= box.z1 + clear;
}

/** How far a point is from a segment, on the plan. */
export function distanceToSegment(p: PlanPoint, a: PlanPoint, b: PlanPoint): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = dx * dx + dz * dz;
  const t = length < 1e-12 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

/**
 * True when the straight line from a to b keeps `clear` from the disc: the disc's middle is put
 * on the line (and kept between its two ends), and what is left between them has to be more than
 * the disc and the body. A line of no length is its one point.
 */
export function segmentClearOfDisc(a: PlanPoint, b: PlanPoint, disc: PlanDisc, clear = BODY_CLEARANCE): boolean {
  return distanceToSegment(disc, a, b) >= disc.radius + clear;
}

/** How near a route (a list of points) comes to a point. */
export function routeDistance(route: readonly PlanPoint[], p: PlanPoint): number {
  if (route.length === 0) return Infinity;
  if (route.length === 1) return Math.hypot(route[0]!.x - p.x, route[0]!.z - p.z);
  let nearest = Infinity;
  for (let i = 1; i < route.length; i += 1) nearest = Math.min(nearest, distanceToSegment(p, route[i - 1]!, route[i]!));
  return nearest;
}

/** The length of a route, in metres. */
export function routeLength(route: readonly PlanPoint[]): number {
  let length = 0;
  for (let i = 1; i < route.length; i += 1) length += Math.hypot(route[i]!.x - route[i - 1]!.x, route[i]!.z - route[i - 1]!.z);
  return length;
}

/**
 * The open ground of one floor: what is in the way, and the points a route may pass. Built once
 * per floor; asked for routes as often as anybody sets off.
 */
export class FloorNavigation {
  private readonly nodes: PlanPoint[];
  /** For each node, the nodes it sees, and how far. */
  private readonly links: { readonly to: number; readonly length: number }[][];

  constructor(
    private readonly obstacles: readonly PlanBox[],
    points: readonly PlanPoint[],
    /** Round ground nobody walks: a way goes round it, by the points given about it. */
    private readonly discs: readonly PlanDisc[] = [],
  ) {
    // Points in the way of something are no use to anybody.
    this.nodes = points.filter((point) => this.standable(point));
    this.links = this.nodes.map(() => []);
    for (let i = 0; i < this.nodes.length; i += 1) {
      for (let j = i + 1; j < this.nodes.length; j += 1) {
        const a = this.nodes[i]!;
        const b = this.nodes[j]!;
        if (!this.sees(a, b)) continue;
        const length = Math.hypot(a.x - b.x, a.z - b.z);
        this.links[i]!.push({ to: j, length });
        this.links[j]!.push({ to: i, length });
      }
    }
  }

  /** True when a body can stand there without touching anything. */
  standable(p: PlanPoint): boolean {
    return this.obstacles.every((box) => pointClear(p, box)) && this.discs.every((disc) => Math.hypot(p.x - disc.x, p.z - disc.z) >= disc.radius + BODY_CLEARANCE);
  }

  /** True when a body can walk the straight line from a to b. */
  sees(a: PlanPoint, b: PlanPoint): boolean {
    return this.obstacles.every((box) => segmentClear(a, b, box)) && this.discs.every((disc) => segmentClearOfDisc(a, b, disc));
  }

  /** The points routes pass (tests and tools read them). */
  get points(): readonly PlanPoint[] {
    return this.nodes;
  }

  /**
   * The shortest way from one point to another: the points to walk to, in order, the last of
   * them `to` itself (the first is not `from`). Straight there when nothing is in the way. null
   * when there is no way: one of the two ends is somewhere a body cannot be, or nothing joins them.
   *
   * `around` is who stands on the floor: the way keeps `PASSING` from each of them where there is
   * such a way (somebody at either end of it is not gone round: they are left, or come to), and
   * is the shortest one as if nobody were there where there is not.
   */
  route(from: PlanPoint, to: PlanPoint, around: readonly PlanPoint[] = []): PlanPoint[] | null {
    const near = (p: PlanPoint, q: PlanPoint) => Math.hypot(p.x - q.x, p.z - q.z) < PASSING;
    const people = around.filter((person) => !near(person, from) && !near(person, to));
    if (people.length > 0) {
      const round = this.shortest(from, to, (a, b) => this.sees(a, b) && people.every((person) => distanceToSegment(person, a, b) >= PASSING));
      if (round) return round;
    }
    return this.shortest(from, to, (a, b) => this.sees(a, b));
  }

  /** The shortest way through the nodes, by the lines `open` lets a body walk. */
  private shortest(from: PlanPoint, to: PlanPoint, open: (a: PlanPoint, b: PlanPoint) => boolean): PlanPoint[] | null {
    if (open(from, to)) return [{ x: to.x, z: to.z }];
    const count = this.nodes.length;
    // Dijkstra over the nodes, with `from` and `to` joined to every node they see.
    const distance = new Array<number>(count).fill(Infinity);
    const previous = new Array<number>(count).fill(-1);
    const done = new Array<boolean>(count).fill(false);
    const ends = new Array<number>(count).fill(Infinity);
    for (let i = 0; i < count; i += 1) {
      const node = this.nodes[i]!;
      if (open(from, node)) distance[i] = Math.hypot(node.x - from.x, node.z - from.z);
      if (open(node, to)) ends[i] = Math.hypot(node.x - to.x, node.z - to.z);
    }
    let best = Infinity;
    let last = -1;
    for (;;) {
      let at = -1;
      for (let i = 0; i < count; i += 1) if (!done[i] && distance[i]! < Infinity && (at < 0 || distance[i]! < distance[at]!)) at = i;
      if (at < 0 || distance[at]! >= best) break;
      done[at] = true;
      if (distance[at]! + ends[at]! < best) {
        best = distance[at]! + ends[at]!;
        last = at;
      }
      for (const link of this.links[at]!) {
        const through = distance[at]! + link.length;
        if (through < distance[link.to]! && open(this.nodes[at]!, this.nodes[link.to]!)) {
          distance[link.to] = through;
          previous[link.to] = at;
        }
      }
    }
    if (last < 0) return null;
    const way: PlanPoint[] = [{ x: to.x, z: to.z }];
    for (let at = last; at >= 0; at = previous[at]!) way.unshift({ x: this.nodes[at]!.x, z: this.nodes[at]!.z });
    return way;
  }
}
