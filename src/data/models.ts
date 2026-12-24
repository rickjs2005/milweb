/**
 * Third-party 3D models the building uses, with what their licences ask for. The sketch room's
 * macaw is built on "Scarlet Macaw" by Mateus Schwaab (Sketchfab), under CC BY 4.0: free for any
 * use, adapted, the credit being the price — the work, its author, the licence, and what was changed.
 * The file is the one the Open Water repository distributes, unchanged (public/models/atelier).
 */
export const MACAW_MODEL = {
  title: "Scarlet Macaw",
  url: "https://sketchfab.com/3d-models/scarlet-macaw-0bb61160866b4811bd79b6d11e3d8907",
  author: "Mateus Schwaab",
  authorUrl: "https://sketchfab.com/Mehrus",
  licence: "CC BY 4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
} as const;

/**
 * The surface the Neural Core's brain is sampled from (tools/neural/brain.mjs): "Brain for Blender" by
 * Anderson M. Winkler, made from MRI and offered for scientific and artistic use under CC BY-SA 3.0.
 * What is kept of it is adapted — points, a dark body and a few lines — and is under the same licence:
 * the two files say so beside themselves (public/experiments/neural-cerebro.LICENSE.txt).
 */
export const BRAIN_MODEL = {
  title: "Brain for Blender",
  url: "https://brainder.org/research/brain-for-blender/",
  author: "Anderson M. Winkler",
  authorUrl: "https://brainder.org/",
  licence: "CC BY-SA 3.0",
  licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
} as const;
