/**
 * Where the people of the floor on stage stand, for the physics world (game/play/PlayWorld.tsx):
 * each has a body the visitor walks into, not through, that follows them about. Written every
 * frame by the scene; never drives React. Those who are not there are parked far under the floors.
 */
export const STAFF_BODIES = 2;

export const staffLink = {
  bodies: Array.from({ length: STAFF_BODIES }, () => ({ x: 0, y: 0, z: 0, on: false })),
  /**
   * The same people for tests and tools, as the HUD publishes it: "id:state:x,z:seat" for each,
   * separated by ";" — empty on a floor without them.
   */
  report: "",
};
