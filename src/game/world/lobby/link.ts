/**
 * Where whoever receives in the lobby is, for the lamp that goes with her (CharacterLights.tsx), and what is going on
 * there, for tests and tools: the HUD publishes `report` as `data-reception`. Written every frame by the scene
 * (WorldDirector.tsx); never drives React.
 *
 *   report   "duty:x,z:waves:noticed:gesture:way" — what she is doing, where she stands, how many times she has waved,
 *            whether she is being looked at (1 or 0), the gesture her hands are making, and how much of the way in the
 *            floor is lit (0 to 1; nothing when no floor is decided on). Empty on every other floor.
 */
export const receptionLink = {
  on: false,
  x: 0,
  z: 0,
  /** Whether the visitor has the miniature open: its lamp comes up a little. */
  model: false,
  report: "",
};
