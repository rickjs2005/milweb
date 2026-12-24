import { ShaderChunk, ShaderLib } from "three";
import { describe, expect, it } from "vitest";
import {
  patchArchShader,
  patchBoundaryShader,
  patchedBoundaryEnvironmentChunk,
  patchedEnvironmentChunk,
  patchedLightsChunk,
  SURFACE_KIND,
  type ArchUniforms,
  type PatchableShader,
} from "@/game/world/exterior/archShader";
import { SURFACES } from "@/game/world/exterior/contract";
import { patchGlassShader } from "@/game/world/exterior/materials";
import { LOBBY_FACE_REACH } from "@/game/world/layout";

/**
 * The surface materials are string patches on three.js' own shader source. These tests run
 * the patches against the installed three: an upgrade that renames a chunk or rewords a
 * line fails here, by name, instead of producing a black building.
 */
const physical = (): PatchableShader => ({
  vertexShader: ShaderLib.physical.vertexShader,
  fragmentShader: ShaderLib.physical.fragmentShader,
  uniforms: {},
});

const uniforms = (): ArchUniforms => ({
  uArchAmbient: { value: 0.01 },
  uArchTime: { value: 0 },
  uArchMoon: { value: null },
  tArchPlanar: { value: null },
  uArchPlanarMatrix: { value: null },
  uArchPlanarMix: { value: 0 },
  tArchLobbyEnv: { value: null },
  uArchLobbyMix: { value: 0 },
  uArchLobbyMin: { value: null },
  uArchLobbyMax: { value: null },
  uArchPorchMin: { value: null },
  uArchPorchMax: { value: null },
  uArchLobbyProbe: { value: null },
});

describe("arch shader patch", () => {
  it("applies cleanly to the installed MeshStandardMaterial shader", () => {
    const shader = physical();
    expect(() => patchArchShader(shader, uniforms())).not.toThrow();

    expect(shader.vertexShader).toContain("vArchPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;");
    expect(shader.fragmentShader).toContain("archSurface( archTone, archRough );");
    expect(shader.fragmentShader).toContain("roughnessFactor = clamp( roughnessFactor + archRough");
    expect(shader.fragmentShader).not.toContain("#include <lights_fragment_maps>");
    expect(Object.keys(shader.uniforms)).toEqual(
      expect.arrayContaining(["uArchAmbient", "tArchPlanar", "uArchPlanarMatrix", "uArchPlanarMix"]),
    );
  });

  it("declares its varyings before the code that uses them", () => {
    const shader = physical();
    patchArchShader(shader, uniforms());
    for (const source of [shader.vertexShader, shader.fragmentShader]) {
      expect(source.indexOf("varying vec3 vArchPos;")).toBeGreaterThan(-1);
      expect(source.indexOf("varying vec3 vArchPos;")).toBeLessThan(source.indexOf("void main()"));
    }
  });

  it("takes diffuse light from the lightmap only and keeps the environment for reflections", () => {
    const chunk = patchedLightsChunk();
    expect(chunk).not.toContain("iblIrradiance += getIBLIrradiance( geometryNormal );");
    expect(chunk).toContain("irradiance += lightMapIrradiance;");
    expect(chunk).toContain("radiance += iblRadiance;");
    expect(chunk).toContain("tArchPlanar");
    // The reflection code must sit where three computes the environment radiance.
    expect(chunk.indexOf("getIBLRadiance")).toBeLessThan(chunk.indexOf("tArchPlanar"));
  });

  it("lets what is inside the lobby reflect the lobby's own probe, fragment by fragment", () => {
    const chunk = patchedEnvironmentChunk();
    // The one lookup reflections make is the one rerouted; three's own stays as the other branch.
    expect(chunk).toContain("if ( archInLobby() )");
    expect(chunk).toContain("textureLod( tArchLobbyEnv, envMapRotation * archLobbyDirection( reflectVec ), roughnessToMip( roughness ) )");
    expect(chunk).toContain("textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) )");
    // What is never indoors is spared the question: the plaza, the street, the pools.
    const outdoors = [SURFACE_KIND.paving, SURFACE_KIND.asphalt, SURFACE_KIND.water];
    expect(chunk).toContain(`#if ${outdoors.map((kind) => `ARCH_KIND == ${kind}`).join(" || ")}`);
    // Both probes are read with the one mip scale three compiles in: they must be the same size.
    expect(ShaderChunk.envmap_common_pars_fragment).toContain("ENVMAP_MAX_LOD");

    const shader = physical();
    patchArchShader(shader, uniforms());
    const source = shader.fragmentShader;
    expect(source).not.toContain("#include <envmap_physical_pars_fragment>");
    // The lobby's helpers are declared before three's environment functions use them.
    expect(source.indexOf("bool archInLobby()")).toBeGreaterThan(-1);
    expect(source.indexOf("bool archInLobby()")).toBeLessThan(source.indexOf("if ( archInLobby() )"));
    expect(Object.keys(shader.uniforms)).toEqual(
      expect.arrayContaining(["tArchLobbyEnv", "uArchLobbyMix", "uArchLobbyMin", "uArchLobbyMax", "uArchPorchMin", "uArchPorchMax", "uArchLobbyProbe"]),
    );
  });

  it("compiles the scene's real-time lights out of the building", () => {
    const shader = physical();
    patchArchShader(shader, uniforms());
    const source = shader.fragmentShader;
    // The macros must be undefined before three's light loops are included...
    const undefined_ = source.indexOf("#undef RE_Direct_RectArea");
    expect(source.indexOf("#undef RE_Direct")).toBeGreaterThan(-1);
    expect(undefined_).toBeGreaterThan(-1);
    expect(undefined_).toBeLessThan(source.indexOf("#include <lights_fragment_begin>"));
    // ...and three must still guard those loops with the macros we undefine.
    const loops = ShaderChunk.lights_fragment_begin;
    for (const kind of ["POINT", "SPOT", "DIR"]) {
      expect(loops).toContain(`NUM_${kind}_LIGHTS > 0 ) && defined( RE_Direct )`);
    }
    expect(loops).toContain("defined( RE_Direct_RectArea )");
    expect(loops).toContain("vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );");
    expect(source).toContain("irradiance = vec3( 0.0 );");
  });

  it("refuses to patch a shader that is not the one it was written for", () => {
    const shader: PatchableShader = { vertexShader: "void main() {}", fragmentShader: "void main() {}", uniforms: {} };
    expect(() => patchArchShader(shader, uniforms())).toThrow(/anchor .* not found/);
  });

  it("refuses to patch twice", () => {
    const shader = physical();
    patchArchShader(shader, uniforms());
    expect(() => patchArchShader(shader, uniforms())).toThrow();
  });

  it("has one distinct pattern per lightmapped surface", () => {
    const kinds = SURFACES.map((name) => SURFACE_KIND[name]);
    expect(new Set(kinds).size).toBe(SURFACES.length);
    const shader = physical();
    patchArchShader(shader, uniforms());
    for (const kind of kinds) {
      expect(shader.fragmentShader).toMatch(new RegExp(`#(el)?if ARCH_KIND == ${kind}\\b`));
    }
    // A kind nobody wrote a pattern for stops the shader instead of drawing as another surface.
    expect(shader.fragmentShader).toContain("#error ARCH_KIND names no surface");
  });
});

describe("boundary shader patch — the glass and the metal of its frames", () => {
  const lobby = () => {
    const { tArchLobbyEnv, uArchLobbyMix, uArchLobbyMin, uArchLobbyMax, uArchPorchMin, uArchPorchMax, uArchLobbyProbe } =
      uniforms();
    return { tArchLobbyEnv, uArchLobbyMix, uArchLobbyMin, uArchLobbyMax, uArchPorchMin, uArchPorchMax, uArchLobbyProbe };
  };

  it("applies cleanly to three's own shader and asks every fragment which side it is on", () => {
    const shader = physical();
    expect(() => patchBoundaryShader(shader, lobby())).not.toThrow();
    const source = shader.fragmentShader;

    expect(source).not.toContain("#include <envmap_physical_pars_fragment>");
    expect(source).toContain("if ( archInLobby() )");
    expect(source).toContain("textureLod( tArchLobbyEnv, envMapRotation * archLobbyDirection( reflectVec ), roughnessToMip( roughness ) )");
    expect(source).toContain("textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) )");
    // The question is asked in front of the face, on the side of whoever looks at it...
    expect(source).toContain("dot( n, cameraPosition - vArchPos ) < 0.0 ? - n : n");
    expect(source).toContain(`* ${LOBBY_FACE_REACH.toFixed(3)};`);
    expect(source).toContain("vec3 at = archFront();");
    // ...and its helpers are declared before three's environment functions use them.
    expect(source.indexOf("vec3 archFront()")).toBeLessThan(source.indexOf("bool archInLobby()"));
    expect(source.indexOf("bool archInLobby()")).toBeLessThan(source.indexOf("if ( archInLobby() )"));
    // Nothing of the lightmapped surfaces comes with it: no pattern, no kind to be undefined.
    expect(source).not.toContain("ARCH_KIND");
    expect(source).not.toContain("archSurface");
    expect(shader.vertexShader).toContain("vArchPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;");
    expect(shader.vertexShader).toContain("vArchNormal = normalize( mat3( modelMatrix ) * objectNormal );");
    expect(Object.keys(shader.uniforms).sort()).toEqual(Object.keys(lobby()).sort());
  });

  it("lives with the glass's own patch, in either order", () => {
    for (const order of [
      [patchGlassShader, (shader: PatchableShader) => patchBoundaryShader(shader, lobby())],
      [(shader: PatchableShader) => patchBoundaryShader(shader, lobby()), patchGlassShader],
    ]) {
      const shader = physical();
      for (const patch of order) expect(() => patch(shader)).not.toThrow();
      expect(shader.fragmentShader).toContain("totalSpecular + totalDiffuse * diffuseColor.a");
      expect(shader.fragmentShader).toContain("if ( archInLobby() )");
    }
  });

  it("refuses to patch twice, and a shader that is not three's", () => {
    const shader = physical();
    patchBoundaryShader(shader, lobby());
    expect(() => patchBoundaryShader(shader, lobby())).toThrow();
    const other: PatchableShader = { vertexShader: "void main() {}", fragmentShader: "void main() {}", uniforms: {} };
    expect(() => patchBoundaryShader(other, lobby())).toThrow(/anchor .* not found/);
  });

  it("is three's environment chunk with the one lookup rerouted, whatever the surface", () => {
    const chunk = patchedBoundaryEnvironmentChunk();
    expect(chunk).toContain("if ( archInLobby() )");
    expect(chunk).not.toContain("ARCH_KIND");
    expect(chunk.length).toBeGreaterThan(ShaderChunk.envmap_physical_pars_fragment.length);
  });
});

describe("glass shader patch", () => {
  it("applies cleanly and outputs premultiplied colour itself", () => {
    const shader = physical();
    expect(() => patchGlassShader(shader)).not.toThrow();
    expect(shader.fragmentShader).not.toContain("#include <opaque_fragment>");
    expect(shader.fragmentShader).not.toContain("#include <premultiplied_alpha_fragment>");
    expect(shader.fragmentShader).toContain("totalSpecular + totalDiffuse * diffuseColor.a");
    // No highlight from the character lights on the panes.
    expect(shader.fragmentShader.indexOf("#undef RE_Direct")).toBeGreaterThan(-1);
    expect(shader.fragmentShader.indexOf("#undef RE_Direct")).toBeLessThan(
      shader.fragmentShader.indexOf("#include <lights_fragment_begin>"),
    );
  });
});
