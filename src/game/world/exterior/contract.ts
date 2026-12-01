/**
 * Asset contract of the exterior GLB. tools/world/pack.mjs refuses to pack a file that
 * breaks it, and an artist replacing the generated building has to honour the same names.
 *
 * Nodes
 *   HQ_Static   every lightmapped surface, one primitive per surface material, UV0 = lightmap
 *   HQ_Lights   luminaires (emissive strips), one primitive per light role
 *   HQ_Glass    fixed glazing
 *   HQ_Frames   glazing frame (metal)
 *   HQ_Sign     lettering (metal)
 *   Door_L / Door_R   sliding leaves, origin at the leaf's bottom centre, closed
 *
 * Materials are matched by name; whatever PBR values the file carries are ignored.
 */
export const NODE = {
  static: "HQ_Static",
  lights: "HQ_Lights",
  glass: "HQ_Glass",
  frames: "HQ_Frames",
  sign: "HQ_Sign",
  doorLeft: "Door_L",
  doorRight: "Door_R",
} as const;

/** The surfaces of the building itself: HQ_Static carries every one of them. */
export const BUILDING_SURFACES = [
  "concrete",
  "blackstone",
  "paving",
  "terrace",
  "steel",
  "plaster",
  "asphalt",
  "water",
] as const;
/** Every lightmapped surface there is: the building's, and what only a floor's room has. */
export const SURFACES = [...BUILDING_SURFACES, "rug"] as const;
export type SurfaceName = (typeof SURFACES)[number];

export const LIGHT_ROLES = ["light_cove", "light_interior", "light_line", "light_ground", "light_window"] as const;
export type LightRole = (typeof LIGHT_ROLES)[number];

export const METAL = "metal";
export const GLASS = "glass";

export const isSurface = (name: string): name is SurfaceName => (SURFACES as readonly string[]).includes(name);
export const isLightRole = (name: string): name is LightRole => (LIGHT_ROLES as readonly string[]).includes(name);
