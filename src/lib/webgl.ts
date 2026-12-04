export interface WebGLReport {
  /** three.js needs WebGL 2; without it the experience falls back to the static page. */
  readonly supported: boolean;
  /** Unmasked renderer string, or "" when the browser hides it. */
  readonly renderer: string;
}

/**
 * Creates a throwaway context to learn whether WebGL 2 works and which GPU drives it.
 * The context is released immediately so it does not count against the browser's limit.
 */
export function probeWebGL(): WebGLReport {
  if (typeof document === "undefined") return { supported: false, renderer: "" };

  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = document.createElement("canvas").getContext("webgl2", {
      failIfMajorPerformanceCaveat: false,
      powerPreference: "high-performance",
    });
  } catch {
    gl = null;
  }
  if (!gl) return { supported: false, renderer: "" };

  let renderer = "";
  const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
  if (debugInfo) {
    renderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? "");
  }
  if (!renderer) renderer = String(gl.getParameter(gl.RENDERER) ?? "");

  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return { supported: true, renderer };
}
