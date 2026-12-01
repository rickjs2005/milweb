import { Vector3 } from "three";

/**
 * Who is standing where. Systems that react to bodies in space — the automatic doors now,
 * triggers and the receptionist later — read this instead of knowing about the camera or
 * the player. Mutable on purpose: it is written every frame and never drives React.
 */
const presences = new Map<string, Vector3>();

export function setPresence(id: string, x: number, y: number, z: number): void {
  const position = presences.get(id);
  if (position) position.set(x, y, z);
  else presences.set(id, new Vector3(x, y, z));
}

export function clearPresence(id: string): void {
  presences.delete(id);
}

/** A body this far above or below a point is on another storey: it is not "near" it. */
const STOREY = 6;

/**
 * Horizontal distance from (x, z) to the nearest presence, or null when nobody is around.
 * With `y`, only presences on that level count: the floors stand over the lobby.
 */
export function nearestPresenceDistance(x: number, z: number, y?: number): number | null {
  let nearest: number | null = null;
  for (const position of presences.values()) {
    if (y !== undefined && Math.abs(position.y - y) > STOREY) continue;
    const distance = Math.hypot(position.x - x, position.z - z);
    if (nearest === null || distance < nearest) nearest = distance;
  }
  return nearest;
}
