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

/**
 * A tray of the open miniature as it is in the picture (CSS pixels, from its top left corner): the box round it, and the
 * outline of its front within that box, as CSS cuts one out. The trays lean in the picture: their boxes overlap, and they do not.
 */
export interface TrayBox {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly outline: string;
}

/**
 * Where the five trays are in the picture while the miniature is open, the first floor's first: the interface lays a
 * button over each (interface/play/LobbyPanels.tsx, Trays). `up` is whether they can be pointed at yet. Written every frame
 * by the scene while the panel is open; and `report`, what the miniature says of itself, for tests and tools.
 */
export const modelLink = {
  up: false,
  trays: [] as TrayBox[],
  /** The five keys on the chamfer of the pedestal, the first floor's first: pressed as the trays are. */
  keys: [] as TrayBox[],
  report: "",
};
