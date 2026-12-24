import {
  Color,
  DoubleSide,
  LinearSRGBColorSpace,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Plane,
  type Texture,
  Vector3,
  Vector4,
} from "three";
import { DISTRICT } from "@/game/world/city/district";
import type { Vec3 } from "@/game/world/layout";
import {
  patchArchShader,
  patchBoundaryShader,
  SURFACE_KIND,
  WALL_KIND,
  type ArchUniforms,
  type PatchableShader,
} from "./archShader";
import { LIGHT_ROLES, SURFACES, type LightRole, type SurfaceName } from "./contract";
import manifest from "./manifest.json";
import { WALL_FINISH } from "./wall";

type Rgb = readonly [number, number, number];
const point = (at?: Vec3) => new Vector3(at?.[0] ?? 0, at?.[1] ?? 0, at?.[2] ?? 0);
const linear = (rgb: readonly number[], scale = 1) =>
  new Color().setRGB((rgb[0] ?? 0) * scale, (rgb[1] ?? 0) * scale, (rgb[2] ?? 0) * scale, LinearSRGBColorSpace);

/** Finish of each surface. Albedo comes from the manifest: it is what the bake bounced light with. */
const FINISH: Record<SurfaceName, { roughness: number; metalness: number; reflections: number }> = {
  concrete: { roughness: 0.82, metalness: 0, reflections: 0.6 },
  blackstone: { roughness: 0.3, metalness: 0, reflections: 1 },
  paving: { roughness: 0.17, metalness: 0, reflections: 0.85 },
  terrace: { roughness: 0.24, metalness: 0, reflections: 1 },
  steel: { roughness: 0.44, metalness: 0.85, reflections: 1 },
  plaster: { roughness: 0.92, metalness: 0, reflections: 0.3 },
  asphalt: { roughness: 0.9, metalness: 0, reflections: 0.06 },
  water: { roughness: 0.03, metalness: 0, reflections: 1 },
  rug: { roughness: 0.97, metalness: 0, reflections: 0.1 },
  wood: { roughness: 0.46, metalness: 0, reflections: 0.7 },
  felt: { roughness: 0.95, metalness: 0, reflections: 0.12 },
};

/**
 * How bright each luminaire reads on screen (scene-linear multiplier of its colour). The
 * light it throws is in the lightmap; this is only the glowing strip itself.
 */
const GLOW: Record<LightRole, number> = {
  light_cove: 16,
  light_interior: 12,
  light_line: 7,
  light_ground: 3.2,
  light_base: 0.72,
  light_window: 1,
};

/**
 * Luminaires that show a colour of the identity rather than a quantity of light: drawn as
 * authored, past the tone curve (which dulls a saturated colour). The slot in the façade
 * is then exactly the signal colour of the interface.
 */
const AS_AUTHORED: ReadonlySet<LightRole> = new Set<LightRole>(["light_window"]);

/**
 * How a flat surface is finished when it has no mirror pass to show. The plaza can then only
 * reflect the probe, which stands in one place and gets the perspective wrong: a duller, honed
 * finish hides that instead of showing it. The pools become a dark, slightly dull sheet
 * instead of a wrong picture. A surface that is not here keeps its finish either way.
 */
const WITHOUT_MIRROR: Partial<Record<SurfaceName, { roughness: number; reflections: number }>> = {
  paving: { roughness: 0.52, reflections: 0.3 },
  water: { roughness: 0.16, reflections: 0.5 },
};

/** The building's flat, reflecting surfaces: the plaza and its two pools. */
const BUILDING_MIRRORS: readonly SurfaceName[] = ["paving", "water"];

/** Frames and lettering: blackened steel. */
const STEEL: Rgb = [0.2, 0.205, 0.215];

export interface PlanarUniforms {
  texture: { value: Texture | null };
  matrix: { value: Matrix4 };
  mix: { value: number };
}

/** The lobby as the reflections know it (see LOBBY_VOLUME in the layout). */
export interface LobbyVolume {
  readonly min: Vec3;
  readonly max: Vec3;
  readonly porchMin: Vec3;
  readonly porchMax: Vec3;
  readonly probe: Vec3;
}

export interface MaterialOptions {
  /** The flat surfaces that show the mirror pass when it is on. Left out: the plaza and the pools. */
  readonly mirrors?: readonly SurfaceName[];
  /** Surfaces of this place finished otherwise than the building's: how rough, and how much of the room they give back. */
  readonly finish?: Partial<Record<SurfaceName, { readonly roughness: number; readonly reflections: number }>>;
  /** How dark its glass is (the building's own is 0.1): the media floor's set stands behind smoked glass. */
  readonly smoke?: number;
  /** The lobby, for the building's own materials. Left out (a floor's room): one probe, the scene's. */
  readonly lobby?: LobbyVolume;
  /** The Moon as the stone outdoors sees it (night.ts). Left out: there is none. */
  readonly moon?: { value: Vector4 };
}

export interface ExteriorMaterials {
  readonly surfaces: Record<SurfaceName, MeshStandardMaterial>;
  /** The wall with the monogram, which is the building's alone (see wall.ts). */
  readonly wall: MeshStandardMaterial;
  readonly lights: Record<LightRole, MeshBasicMaterial>;
  readonly metal: MeshStandardMaterial;
  readonly glass: MeshStandardMaterial;
  /** Shared by the plaza and the pools; written by the mirror pass. */
  readonly planar: PlanarUniforms;
  /** Seconds since the building was put up: the water moves by it. */
  readonly time: { value: number };
  /** Compiles the mirror lookup in or out of the flat surfaces that can show it. */
  setPlanarEnabled(enabled: boolean): void;
  /**
   * Gives the lobby its own reflections (a prefiltered probe taken inside it), or takes them
   * away with null. Without a lobby in the options this does nothing.
   */
  setLobbyProbe(probe: Texture | null): void;
  /**
   * Dims the building's own lighting as a whole, 0..1: the baked light on every surface and
   * the strips that throw it, together. 1 is the building as it was baked. The strips of the
   * roles in `keep` stay as bright as they were baked (a cinema's lights at the ends of its rows).
   */
  setPower(power: number, keep?: readonly LightRole[]): void;
  dispose(): void;
}

function replaceOnce(source: string, anchor: string, replacement: string): string {
  if (!source.includes(anchor)) {
    throw new Error(`Glass shader patch: anchor "${anchor}" not found. Did three.js change?`);
  }
  return source.replace(anchor, replacement);
}

/**
 * Glass keeps its reflections at full strength however transparent it is: the output is
 * premultiplied by hand, with reflection added on top of the tinted see-through part.
 * Like the rest of the building it ignores the real-time lights: those stand in for
 * luminaires whose reflections the probe already carries, and would add a second hot spot.
 */
export function patchGlassShader(shader: PatchableShader): void {
  shader.fragmentShader = replaceOnce(
    shader.fragmentShader,
    "#include <lights_fragment_begin>",
    /* glsl */ `
    #undef RE_Direct
    #undef RE_Direct_RectArea
    #include <lights_fragment_begin>
    `,
  );
  shader.fragmentShader = replaceOnce(
    shader.fragmentShader,
    "#include <opaque_fragment>",
    /* glsl */ `
    float glassMirror = clamp( max( totalSpecular.r, max( totalSpecular.g, totalSpecular.b ) ), 0.0, 1.0 );
    gl_FragColor = vec4( totalSpecular + totalDiffuse * diffuseColor.a, clamp( diffuseColor.a + glassMirror, 0.0, 1.0 ) );
    `,
  );
  shader.fragmentShader = replaceOnce(shader.fragmentShader, "#include <premultiplied_alpha_fragment>", "");
}

export function createExteriorMaterials(lightmap: Texture, options: MaterialOptions = {}): ExteriorMaterials {
  const mirrors = options.mirrors ?? BUILDING_MIRRORS;
  const lobby = options.lobby;
  const planar: PlanarUniforms = {
    texture: { value: null },
    matrix: { value: new Matrix4() },
    mix: { value: 0 },
  };
  const archUniforms: ArchUniforms = {
    // A wall sees half the sky; anything darker than a third of open-sky ambient is enclosed.
    uArchAmbient: { value: manifest.lightmap.skyAmbient * 0.3 },
    uArchTime: { value: 0 },
    // Said in full: a Vector4 left to itself has its last number at 1, and every floor would have a Moon.
    uArchMoon: options.moon ?? { value: new Vector4(0, 0, 1, 0) },
    tArchPlanar: planar.texture,
    uArchPlanarMatrix: planar.matrix,
    uArchPlanarMix: planar.mix,
    tArchLobbyEnv: { value: null },
    uArchLobbyMix: { value: 0 },
    uArchLobbyMin: { value: point(lobby?.min) },
    uArchLobbyMax: { value: point(lobby?.max) },
    uArchPorchMin: { value: point(lobby?.porchMin) },
    uArchPorchMax: { value: point(lobby?.porchMax) },
    uArchLobbyProbe: { value: point(lobby?.probe) },
  };
  const albedo = manifest.albedo as Record<SurfaceName, number[]>;
  const lightColor = manifest.lightColor as Record<LightRole, number[]>;

  const surfaces = {} as Record<SurfaceName, MeshStandardMaterial>;
  const finishOf = (name: SurfaceName) => ({ ...FINISH[name], ...options.finish?.[name] });
  for (const name of SURFACES) {
    const finish = finishOf(name);
    const material = new MeshStandardMaterial({
      name,
      color: linear(albedo[name]),
      roughness: finish.roughness,
      metalness: finish.metalness,
      envMapIntensity: finish.reflections,
      lightMap: lightmap,
      // The atlas stores irradiance / pi and three multiplies by albedo / pi.
      lightMapIntensity: Math.PI,
      dithering: true,
    });
    material.defines = { ...material.defines, ARCH_KIND: SURFACE_KIND[name] };
    material.onBeforeCompile = (shader) => patchArchShader(shader, archUniforms);
    surfaces[name] = material;
  }

  const wall = new MeshStandardMaterial({
    name: "wall",
    color: linear(WALL_FINISH.albedo),
    roughness: WALL_FINISH.roughness,
    metalness: 0,
    envMapIntensity: WALL_FINISH.reflections,
    lightMap: lightmap,
    lightMapIntensity: Math.PI,
    dithering: true,
  });
  wall.defines = { ...wall.defines, ARCH_KIND: WALL_KIND };
  wall.onBeforeCompile = (shader) => patchArchShader(shader, archUniforms);

  // The asphalt was modelled when there was nothing round the building. Now there is a city,
  // and its streets begin at the kerb of the headquarters' block: the asphalt stops there.
  const { west, east, south, north } = DISTRICT.compound;
  surfaces.asphalt.clippingPlanes = [
    new Plane(new Vector3(1, 0, 0), -west),
    new Plane(new Vector3(-1, 0, 0), east),
    new Plane(new Vector3(0, 0, 1), -south),
    new Plane(new Vector3(0, 0, -1), north),
  ];

  const lights = {} as Record<LightRole, MeshBasicMaterial>;
  const glow = {} as Record<LightRole, Color>;
  for (const role of LIGHT_ROLES) {
    glow[role] = linear(lightColor[role], GLOW[role]);
    lights[role] = new MeshBasicMaterial({
      name: role,
      color: glow[role].clone(),
      toneMapped: !AS_AUTHORED.has(role),
      // Strips sit a few millimetres proud of their surface; the offset keeps them from
      // z-fighting with it at a distance.
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      dithering: true,
    });
  }

  // The frames and the glass stand in the wall between the lobby and the plaza: each of their
  // faces reflects the side it looks at (see patchBoundaryShader).
  const metal = new MeshStandardMaterial({
    name: "metal",
    color: linear(STEEL),
    metalness: 1,
    roughness: 0.34,
    dithering: true,
  });
  metal.onBeforeCompile = (shader) => patchBoundaryShader(shader, archUniforms);

  const glass = new MeshStandardMaterial({
    name: "glass",
    color: linear([0.02, 0.024, 0.026]),
    metalness: 0,
    roughness: 0.03,
    transparent: true,
    opacity: options.smoke ?? 0.1,
    premultipliedAlpha: true,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
    dithering: true,
  });
  glass.onBeforeCompile = (shader) => {
    patchGlassShader(shader);
    patchBoundaryShader(shader, archUniforms);
  };

  // Water has no colour of its own to light: whatever the bake left on it (the lines of light
  // round the kerb, and their noise) would read as scum. It keeps the lightmap only to know
  // whether it is under open sky.
  surfaces.water.color.setScalar(0);
  /** Compiles the mirror lookup in or out of a flat, reflecting surface, and finishes it to suit. */
  const mirrored = (name: SurfaceName, enabled: boolean, recompile: boolean) => {
    const material = surfaces[name];
    const finish = enabled ? finishOf(name) : (WITHOUT_MIRROR[name] ?? finishOf(name));
    material.roughness = finish.roughness;
    material.envMapIntensity = finish.reflections;
    if (!recompile) return;
    const defines: Record<string, unknown> = { ...material.defines };
    if (enabled) defines.ARCH_PLANAR = "";
    else delete defines.ARCH_PLANAR;
    material.defines = defines;
    material.needsUpdate = true;
  };
  // Until the pass is switched on, the surfaces that could show it are finished without it.
  let planarEnabled = false;
  for (const name of mirrors) mirrored(name, false, false);
  return {
    surfaces,
    wall,
    lights,
    metal,
    glass,
    planar,
    time: archUniforms.uArchTime,
    setPlanarEnabled(enabled) {
      if (planarEnabled === enabled) return;
      planarEnabled = enabled;
      for (const name of mirrors) mirrored(name, enabled, true);
    },
    setLobbyProbe(probe) {
      if (!lobby) return;
      archUniforms.tArchLobbyEnv.value = probe;
      archUniforms.uArchLobbyMix.value = probe ? 1 : 0;
    },
    setPower(power, keep = []) {
      for (const name of SURFACES) surfaces[name].lightMapIntensity = Math.PI * power;
      wall.lightMapIntensity = Math.PI * power;
      for (const role of LIGHT_ROLES) lights[role].color.copy(glow[role]).multiplyScalar(keep.includes(role) ? 1 : power);
    },
    dispose() {
      for (const name of SURFACES) surfaces[name].dispose();
      wall.dispose();
      for (const role of LIGHT_ROLES) lights[role].dispose();
      metal.dispose();
      glass.dispose();
    },
  };
}
