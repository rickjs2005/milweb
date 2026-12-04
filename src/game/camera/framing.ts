/** Shots are composed for this aspect ratio. */
export const DESIGN_ASPECT = 16 / 9;

const MAX_FOV = 78;

/**
 * Vertical field of view for a viewport of the given aspect ratio.
 *
 * Wider than 16:9 keeps the designed FOV (the sides simply show more). Narrower viewports
 * would crop the building at the sides, so the lens opens up — but only part of the way:
 * matching the full horizontal view on a phone would need a fisheye.
 */
export function verticalFov(designFov: number, aspect: number): number {
  if (!(aspect > 0) || aspect >= DESIGN_ASPECT) return designFov;
  const widen = Math.pow(DESIGN_ASPECT / aspect, 0.6);
  const half = Math.atan(Math.tan((designFov * Math.PI) / 360) * widen);
  return Math.min(MAX_FOV, (half * 360) / Math.PI);
}
