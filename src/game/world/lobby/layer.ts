/**
 * The layer the lobby's small things are on: whoever receives, the miniature, the fittings and the words. The visitor's
 * camera draws it; the plaza's mirror (exterior/planarReflection.ts), which draws everything it can see over again, does
 * not: from out there none of them could be told in it, and each would cost a second drawing on every frame.
 */
export const LOBBY_LAYER = 1;
