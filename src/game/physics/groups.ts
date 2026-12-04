import { interactionGroups } from "@react-three/rapier";
import type { ColliderKind } from "./colliders";

/** Collision group indices (Rapier has 16). */
const SOLID = 0;
const GLASS = 1;
const BOUNDS = 2;
const PLAYER = 3;
const CAMERA = 4;

/** Groups of the world's colliders, by kind. Each belongs to its own group and meets everyone. */
export const KIND_GROUPS: Record<ColliderKind, number> = {
  solid: interactionGroups(SOLID),
  glass: interactionGroups(GLASS),
  bounds: interactionGroups(BOUNDS),
};

export const PLAYER_GROUPS = interactionGroups(PLAYER);

/** The camera's line of sight is stopped by solid things only: it looks through glass. */
export const SIGHT_GROUPS = interactionGroups(CAMERA, [SOLID]);
