import { GENESIS, labBoxes } from "@/game/world/floors/lab/plan";
import { atelierBoxes } from "@/game/world/floors/atelier/plan";
import { studioBoxes } from "@/game/world/floors/studio/plan";
import { HQ, lobbySofaFootprint, STAIRS_BOTTOM_Z, type Vec3 } from "@/game/world/layout";
import { chairFootprint, faceVector, FLOORS, ROOM, sofaFootprint, STATION_FIN } from "@/game/world/places";

/**
 * solid   stops bodies and blocks the camera's line of sight
 * glass   stops bodies; the camera looks straight through it
 * bounds  invisible edge of the playable grounds; stops bodies only
 */
export type ColliderKind = "solid" | "glass" | "bounds";

export interface BoxCollider {
  readonly id: string;
  readonly kind: ColliderKind;
  readonly center: Vec3;
  readonly halfExtents: Vec3;
  /** Rotation about the x axis in radians (only the stair ramp uses it). */
  readonly pitch?: number;
}

/** How far the playable grounds reach beyond the plaza, in metres. */
export const GROUNDS = { halfWidth: 46, nearZ: -29, farZ: 62 } as const;

/** Tall enough that nothing walks over it. */
const WALL_TOP = 8;
/** Thickness of the steel box the vestibule is. */
const VESTIBULE_SHELL = 0.18;

function box(
  id: string,
  kind: ColliderKind,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
): BoxCollider {
  return {
    id,
    kind,
    center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
    halfExtents: [Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2],
  };
}

/**
 * The bank of lifts at one stop: the wall the doorways are cut in, the cabins behind it, the
 * band of stone in front. `y` is the floor there; walls run from `zFrom` to `zTo`.
 * The leaves of the doors move, so they are the lift system's business (see liftDoorCollider).
 */
function liftBank(
  colliders: BoxCollider[],
  prefix: string,
  y: number,
  top: number,
  zFrom: number,
  zTo: number,
  cladTop: number,
): void {
  const { lifts } = HQ;
  const wallBack = lifts.wallX + lifts.wall;
  const liftBack = wallBack + lifts.cabinDepth;
  const cladX = lifts.wallX - 0.09;
  const cabins = [...lifts.centersZ].sort((a, b) => a - b);
  let pierFrom = zFrom;
  let cladFrom: number = lifts.cladFarZ;
  cabins.forEach((zc, index) => {
    const n = index + 1;
    const cz0 = zc - lifts.cabinWidth / 2;
    const cz1 = zc + lifts.cabinWidth / 2;
    const dz0 = zc - lifts.doorWidth / 2;
    const dz1 = zc + lifts.doorWidth / 2;
    colliders.push(box(`${prefix}-pier-${n}`, "solid", lifts.wallX, liftBack, y, top, pierFrom, cz0));
    colliders.push(box(`${prefix}-${n}-jamb-far`, "solid", lifts.wallX, wallBack, y, top, cz0, dz0));
    colliders.push(box(`${prefix}-${n}-jamb-near`, "solid", lifts.wallX, wallBack, y, top, dz1, cz1));
    colliders.push(box(`${prefix}-${n}-head`, "solid", lifts.wallX, wallBack, y + lifts.doorHeight, top, dz0, dz1));
    colliders.push(box(`${prefix}-${n}-roof`, "solid", wallBack, liftBack, y + lifts.cabinHeight, top, cz0, cz1));
    colliders.push(box(`${prefix}-clad-${n}`, "solid", cladX, lifts.wallX, y, cladTop, cladFrom, dz0));
    pierFrom = cz1;
    cladFrom = dz1;
  });
  colliders.push(box(`${prefix}-pier-${cabins.length + 1}`, "solid", lifts.wallX, liftBack, y, top, pierFrom, zTo));
  colliders.push(box(`${prefix}-clad-${cabins.length + 1}`, "solid", cladX, lifts.wallX, y, cladTop, cladFrom, lifts.cladNearZ));
}

/**
 * Collision geometry of the exterior, derived from the same layout file as the visible
 * building: boxes for everything a body can touch, and one ramp over the stairs (a character
 * glides up a slope; individual 15 cm steps would make it, and the camera, stutter).
 *
 * The sliding door leaves are not here: they move, so the physics world animates them.
 */
export function exteriorColliders(): BoxCollider[] {
  const { podium, stairs, cheek, portal, reception, doors, benches, arch, wing, slab, signWall } = HQ;
  const { lifts, memorial, lobbyMark, pools, trees } = HQ;
  /** Behind the cabins of the lifts the right-hand mass begins. */
  const liftBack = lifts.wallX + lifts.wall + lifts.cabinDepth;
  const H = podium.height;
  const glazingZ = -portal.depth;
  const colliders: BoxCollider[] = [];

  // Ground and podium.
  colliders.push(box("ground", "solid", -160, 160, -1, 0, -80, 200));
  colliders.push(box("podium", "solid", -podium.halfWidth, podium.halfWidth, -1, H, podium.backZ, podium.frontZ));

  // Stair ramp: its top surface runs from the plaza at the first riser to the terrace edge.
  const run = STAIRS_BOTTOM_Z - podium.frontZ;
  const pitch = Math.atan2(H, run);
  const thickness = 0.1;
  const normal: Vec3 = [0, Math.cos(pitch), Math.sin(pitch)];
  colliders.push({
    id: "stairs",
    kind: "solid",
    center: [0, H / 2 - normal[1] * thickness, podium.frontZ + run / 2 - normal[2] * thickness],
    halfExtents: [stairs.halfWidth, thickness, Math.hypot(H, run) / 2],
    pitch,
  });

  for (const side of [-1, 1] as const) {
    const label = side < 0 ? "left" : "right";
    const inner = side * stairs.halfWidth;
    const outer = side * (stairs.halfWidth + cheek.width);
    colliders.push(
      box(`cheek-${label}`, "solid", Math.min(inner, outer), Math.max(inner, outer), 0, cheek.height, cheek.backZ, cheek.frontZ),
    );

    // The glass wall of the lobby, either side of the vestibule: a body stops, a camera sees through.
    const jamb = side * portal.halfWidth;
    const shell = side * (portal.halfWidth + VESTIBULE_SHELL);
    const lobbyWall = side * reception.halfWidth;
    colliders.push(
      box(`atrium-${label}`, "glass", Math.min(shell, lobbyWall), Math.max(shell, lobbyWall), H, WALL_TOP, -0.06, 0.06),
    );
    // The steel box of the vestibule, standing inside the lobby.
    colliders.push(
      box(`vestibule-${label}`, "solid", Math.min(jamb, shell), Math.max(jamb, shell), H, portal.top + VESTIBULE_SHELL, glazingZ, 0),
    );
    // The lobby's own side wall, and everything behind it.
    const edge = side * podium.halfWidth;
    const massInner = side > 0 ? liftBack : lobbyWall;
    colliders.push(
      box(`mass-${label}`, "solid", Math.min(massInner, edge), Math.max(massInner, edge), H, WALL_TOP, podium.backZ, 0),
    );

    // The pool on this side of the approach, kerb and water together, and the planters of the allee.
    const poolInner = side * pools.innerX;
    const poolOuter = side * pools.outerX;
    colliders.push(
      box(`pool-${label}`, "solid", Math.min(poolInner, poolOuter), Math.max(poolInner, poolOuter), 0, pools.rimHeight, pools.nearZ, pools.farZ),
    );
    for (const [index, z] of trees.z.entries()) {
      const x = side * trees.x;
      const half = trees.planter / 2;
      colliders.push(box(`planter-${label}-${index + 1}`, "solid", x - half, x + half, 0, trees.planterHeight, z - half, z + half));
    }

    // Fixed glazing beside the doors.
    const doorEdge = side * doors.leafWidth;
    colliders.push(
      box(`sidelight-${label}`, "glass", Math.min(doorEdge, jamb), Math.max(doorEdge, jamb), H, portal.top, glazingZ - 0.06, glazingZ + 0.06),
    );

    for (const [index, z] of benches.z.entries()) {
      const x = side * benches.x;
      colliders.push(
        box(
          `bench-${label}-${index + 1}`,
          "solid",
          x - benches.width / 2,
          x + benches.width / 2,
          0,
          benches.height,
          z - benches.length / 2,
          z + benches.length / 2,
        ),
      );
    }
  }

  colliders.push(box("mass-back", "solid", -reception.halfWidth, reception.halfWidth, H, WALL_TOP, podium.backZ, reception.backZ));
  colliders.push(box("vestibule-roof", "solid", -portal.halfWidth - VESTIBULE_SHELL, portal.halfWidth + VESTIBULE_SHELL, portal.top, portal.top + VESTIBULE_SHELL, glazingZ, 0));

  // What stands in front of the glass. The slabs of the arch lean: near their feet they are
  // lower than a person, so the foot of each is solid as far in as its underside is under 2.7 m.
  const reach = 1.8;
  colliders.push(box("arch-foot-left", "solid", arch.left.outerX, arch.left.innerX + reach, H, WALL_TOP, 0, arch.frontZ));
  colliders.push(box("arch-foot-right", "solid", arch.right.innerX - reach, arch.right.outerX, H, WALL_TOP, 0, arch.frontZ));
  colliders.push(box("wing", "solid", wing.west, arch.left.outerX, H, WALL_TOP, 0, wing.eaveZ));
  colliders.push(box("slab", "solid", slab.footX, slab.east, H, WALL_TOP, 0, slab.frontZ));
  colliders.push(box("sign-wall", "solid", signWall.west, signWall.east, H, signWall.top, signWall.backZ, podium.frontZ));

  // The lifts: two cabins behind the lobby's right wall, open to it through a doorway each.
  // In the lobby the band of stone round the doors rises to the memorial's height.
  liftBank(colliders, "lift", H, WALL_TOP, podium.backZ, 0, reception.liftCladTop);

  // The memorial against the left wall, its bench, and the panel behind the desk.
  const lobbyWest = -reception.halfWidth;
  colliders.push(box("memorial", "solid", lobbyWest, lobbyWest + memorial.thickness, H, memorial.top, memorial.farZ, memorial.nearZ));
  const seat = memorial.bench;
  colliders.push(box("memorial-bench", "solid", seat.x0, seat.x1, H, H + seat.height, seat.z0, seat.z1));
  colliders.push(
    box("lobby-mark", "solid", -lobbyMark.halfWidth, lobbyMark.halfWidth, H, lobbyMark.top, reception.backZ, reception.backZ + lobbyMark.proud),
  );

  const desk = reception.desk;
  colliders.push(box("desk", "solid", -desk.halfWidth, desk.halfWidth, H, H + desk.height, desk.backZ, desk.frontZ));
  // Behind the desk is where one works at it: nobody walks round it. (Whoever receives stands on the
  // visitors' side since 23 Dec 2026, and has a body of her own: staff/link.ts.) It stops bodies
  // only, so the camera of somebody standing beside the desk is not pushed about.
  colliders.push(
    box("desk-post", "bounds", -desk.halfWidth, desk.halfWidth, H, H + 2.2, reception.backZ + lobbyMark.proud, desk.backZ),
  );

  // The miniature of the building: its pedestal, and the model on it, as tall as its arch. The
  // camera is kept out of both.
  const { model } = reception;
  const small = 1 / model.scale;
  colliders.push(box("model", "solid", model.x0, model.x1, H, H + model.height, model.z0, model.z1));
  colliders.push(
    box("model-building", "solid", model.origin.x + model.cut * small, model.origin.x + arch.frontZ * small, H + model.height, H + model.height + arch.outerApexY * small, model.origin.z - slab.east * small, model.origin.z - wing.west * small),
  );

  // What the lobby is furnished with: each sofa with its back, what the reading corner has beside them, the low table, the
  // bench, the planters.
  const decor = reception.decor;
  for (const sofa of decor.sofas) {
    const { x0, x1, z0, z1 } = lobbySofaFootprint(sofa);
    colliders.push(box(sofa.id, "solid", x0, x1, H, H + decor.sofa.back, z0, z1));
  }
  // The corner to read in: the short bookcase against the wall, and the block its lamp stands on.
  const { shelf, side } = decor.reading;
  colliders.push(box("reading-shelf", "solid", shelf.x0, shelf.x1, H, H + shelf.height, shelf.z0, shelf.z1));
  colliders.push(box("reading-side", "solid", side.x0, side.x1, H, H + decor.reading.lamp.height, side.z0, side.z1));
  colliders.push(box("lounge-table", "solid", decor.table.x0, decor.table.x1, H, H + decor.table.height, decor.table.z0, decor.table.z1));
  colliders.push(box("lobby-bench", "solid", decor.bench.x0, decor.bench.x1, H, H + decor.bench.height, decor.bench.z0, decor.bench.z1));
  for (const planter of decor.planters) {
    const half = planter.size / 2;
    colliders.push(
      box(planter.id, "solid", planter.x - half, planter.x + half, H, H + decor.planter.height, planter.z - half, planter.z + half),
    );
  }

  // Edge of the grounds: the fog is not a place to get lost in.
  const { halfWidth, nearZ, farZ } = GROUNDS;
  colliders.push(box("bounds-left", "bounds", -halfWidth - 1, -halfWidth, -1, WALL_TOP, nearZ, farZ));
  colliders.push(box("bounds-right", "bounds", halfWidth, halfWidth + 1, -1, WALL_TOP, nearZ, farZ));
  colliders.push(box("bounds-front", "bounds", -halfWidth - 1, halfWidth + 1, -1, WALL_TOP, farZ, farZ + 1));
  colliders.push(box("bounds-back", "bounds", -halfWidth - 1, halfWidth + 1, -1, WALL_TOP, nearZ - 1, nearZ));

  return colliders;
}

/** The square of floor a host stands on, as a body meets it (metres across). */
export const HOST_POST = 0.56;

/**
 * Collision geometry of the floors the lifts go to, from the same file the Blender build reads.
 * Every floor is always there: they stand over one another and never meet.
 */
export function floorColliders(): BoxCollider[] {
  const { lifts, podium } = HQ;
  const liftBack = lifts.wallX + lifts.wall + lifts.cabinDepth;
  const { west, east, back, front } = ROOM;
  const colliders: BoxCollider[] = [];
  for (const floor of FLOORS) {
    const { id, y } = floor;
    const top = y + floor.ceiling;
    colliders.push(box(`${id}-slab`, "solid", west - 1, liftBack + 1, y - 1, y, back - 1, front + 1));
    colliders.push(box(`${id}-ceiling`, "solid", west - 1, east, top, top + 1, back - 1, front + 1));
    colliders.push(box(`${id}-wall-west`, "solid", west - 1, west, y, top, back, front));
    // The Lab's back wall leaves the passage to Project Genesis open: the passage's own walls close it there (floors/lab/plan.ts, GENESIS).
    if (floor.cavern) {
      colliders.push(box(`${id}-wall-back`, "solid", west - 1, GENESIS.x0, y, top, back - 1, back));
      colliders.push(box(`${id}-wall-back-east`, "solid", GENESIS.x1, east, y, top, back - 1, back));
    } else colliders.push(box(`${id}-wall-back`, "solid", west - 1, east, y, top, back - 1, back));
    // A floor with a window: bodies stop at the glass, the camera looks through it.
    colliders.push(box(`${id}-wall-front`, floor.window ? "glass" : "solid", west - 1, east, y, top, front, front + 1));
    liftBank(colliders, `${id}-lift`, y, top + 1, back - 1, front + 1, Math.min(y + lifts.cladTop - podium.height, top));
    colliders.push(box(`${id}-lift-back`, "solid", liftBack, liftBack + 1, y, top + 1, back - 1, front + 1));
    for (const block of floor.blocks) {
      colliders.push(box(`${id}-${block.id}`, "solid", block.x0, block.x1, y, y + block.height, block.z0, block.z1));
    }
    // The Lab's cavern: its pit, closed by the railing, and the workshop's front (floors/lab/plan.ts).
    if (floor.cavern) {
      for (const item of labBoxes()) colliders.push(box(`${id}-${item.id}`, item.kind, item.x0, item.x1, y + item.y0, y + item.y1, item.z0, item.z1));
    }
    // The sketch room as an atelier: its table, its benches, the index's lectern, the stools (floors/atelier/plan.ts).
    if (floor.atelier) {
      for (const item of atelierBoxes()) colliders.push(box(`${id}-${item.id}`, "solid", item.x0, item.x1, y, y + item.height, item.z0, item.z1));
    }
    // The media floor as a studio: the mass that closes it, the set behind its glass and what stands in it (floors/studio/plan.ts).
    if (floor.studio) {
      for (const item of studioBoxes()) colliders.push(box(`${id}-${item.id}`, item.kind, item.x0, item.x1, y + item.y0, y + item.y1, item.z0, item.z1));
    }
    // The tank over the aquarium's stand: glass and water, but it stops the camera as well as a
    // body — a camera pulled in front of it is better than one that ends up under the water.
    if (floor.aquarium) {
      const { stand, mat, height } = floor.aquarium;
      const base = y + stand.height;
      colliders.push(box(`${id}-aquarium`, "solid", stand.x0, stand.x1, base, base + mat + height, stand.z0, stand.z1));
    }
    for (const item of floor.boxes) {
      colliders.push(box(`${id}-${item.id}`, "solid", item.x0, item.x1, y + item.y0, y + item.y1, item.z0, item.z1));
    }
    for (const rack of floor.racks) {
      colliders.push(box(`${id}-${rack.id}`, "solid", rack.x0, rack.x1, y, y + rack.height, rack.z0, rack.z1));
    }
    // The fins of steel that frame the Research Lab's stations, floor to ceiling, out of their wall.
    for (const station of floor.stations) {
      const [, nz] = faceVector(station.face);
      const [z0, z1] = [station.z, station.z + nz * STATION_FIN].sort((a, b) => a - b) as [number, number];
      for (const [end, x] of [["west", station.x0], ["east", station.x1]] as const) {
        colliders.push(box(`${id}-${station.id}-fin-${end}`, "solid", x - 0.05, x + 0.05, y, y + floor.ceiling, z0, z1));
      }
    }
    for (const pylon of floor.pylons) {
      const hw = pylon.width / 2;
      const ht = pylon.thickness / 2;
      colliders.push(box(`${id}-${pylon.id}`, "solid", pylon.x - hw, pylon.x + hw, y, y + pylon.height, pylon.z - ht, pylon.z + ht));
    }
    // What the room is furnished with: each sofa with its back, each chair with its, the floor
    // lamps (a post is thin; its collider is a hand wider), the planters, the shelving. The
    // raft hangs over everybody's head: it stops only the camera.
    const { sofa, sofas, chair, chairs, lamp, lamps, shelving, raft, planter, planters } = floor.furniture;
    for (const item of sofas) {
      const foot = sofaFootprint(item, sofa.backDepth);
      colliders.push(box(`${id}-${item.id}`, "solid", foot.x0, foot.x1, y, y + sofa.back, foot.z0, foot.z1));
    }
    for (const item of chairs) {
      const foot = chairFootprint(item, chair);
      colliders.push(box(`${id}-${item.id}`, "solid", foot.x0, foot.x1, y, y + chair.back, foot.z0, foot.z1));
    }
    for (const item of lamps) {
      colliders.push(box(`${id}-${item.id}`, "solid", item.x - 0.1, item.x + 0.1, y, y + lamp.height, item.z - 0.1, item.z + 0.1));
    }
    for (const item of planters) {
      const half = item.size / 2;
      colliders.push(box(`${id}-${item.id}`, "solid", item.x - half, item.x + half, y, y + planter.height, item.z - half, item.z + half));
    }
    if (shelving) {
      colliders.push(box(`${id}-shelving`, "solid", shelving.x0, shelving.x1, y, y + shelving.height, back, back + shelving.depth));
    }
    if (raft) {
      colliders.push(box(`${id}-raft`, "solid", raft.x0, raft.x1, y + raft.y, y + raft.y + raft.thickness, raft.z0, raft.z1));
    }
    // Whoever receives on the floor stands at their place: nobody walks through them. It stops
    // bodies only, as the receptionist's post does, so that a camera beside them is left alone.
    if (floor.host) {
      const half = HOST_POST / 2;
      colliders.push(box(`${id}-host`, "bounds", floor.host.x - half, floor.host.x + half, y, y + 2, floor.host.z - half, floor.host.z + half));
    }
    // The people of a floor nobody receives on walk about it: their bodies follow them (staffBody,
    // and game/play/PlayWorld.tsx), and are not here.
  }
  return colliders;
}

/**
 * The shut doors of a lift as one collider, with the floor at y = 0: whoever animates the doors
 * stands it at the stop the visitor is at, and takes it away while the leaves are apart.
 */
export function liftDoorCollider(cabin: number): BoxCollider {
  const { lifts } = HQ;
  const zc = lifts.centersZ[cabin] ?? lifts.centersZ[0]!;
  return box(
    `lift-door-${cabin + 1}`,
    "solid",
    lifts.wallX + 0.04,
    lifts.wallX + lifts.wall - 0.04,
    0,
    lifts.doorHeight,
    zc - lifts.doorWidth / 2,
    zc + lifts.doorWidth / 2,
  );
}

/** A sliding door leaf as a collider, in its closed position. */
export function doorLeafCollider(side: -1 | 1): BoxCollider {
  const { podium, doors } = HQ;
  const inner = side * 0.004;
  const outer = side * doors.leafWidth;
  return box(
    side < 0 ? "door-left" : "door-right",
    "glass",
    Math.min(inner, outer),
    Math.max(inner, outer),
    podium.height,
    podium.height + doors.height,
    doors.z - 0.03,
    doors.z + 0.03,
  );
}

/** True when an upright body of the given radius at (x, feetY, z) would overlap the box. */
export function overlapsBody(collider: BoxCollider, x: number, feetY: number, z: number, radius: number, height: number): boolean {
  if (collider.pitch) return false; // the ramp is walked on, never walked into
  const [cx, cy, cz] = collider.center;
  const [hx, hy, hz] = collider.halfExtents;
  const lift = 0.05; // standing on a surface is not being inside it
  return (
    Math.abs(x - cx) < hx + radius &&
    Math.abs(z - cz) < hz + radius &&
    feetY + height > cy - hy &&
    feetY + lift < cy + hy
  );
}

/**
 * The body of one of the people of a floor nobody receives on, with their feet at the origin: it
 * follows them about (game/staff/link.ts). As a host's post, it stops bodies only, so a camera
 * beside them is left alone.
 */
export const STAFF_BODY = { half: 0.22, height: 1.8 } as const;
