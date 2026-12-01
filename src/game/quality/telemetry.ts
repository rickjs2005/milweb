/**
 * Live renderer numbers, written by the render loop and read by the settings panel on a
 * timer. Deliberately not React state: it changes every second and nothing should re-render.
 */
export const renderTelemetry = {
  fps: 0,
  dpr: 1,
};
