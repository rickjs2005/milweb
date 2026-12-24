"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { BackSide, Color, LinearSRGBColorSpace, ShaderMaterial, Vector3, type Mesh } from "three";
import { CITY_HAZE } from "@/game/world/city/district";
import { createMoonMap } from "@/game/world/night/moonFace";
import { nightUniforms, SKY } from "@/game/world/night/night";
import { SKY_FRAGMENT, SKY_VERTEX } from "@/game/world/night/sky";

/**
 * What the fog dissolves the plaza into, scene-linear. It is not the sky's own colour down there
 * (see night.ts): it is tuned with the stone, and every surface of the building is graded with it.
 */
const FOG: [number, number, number] = [0.0058, 0.0058, 0.0066];
/** Faint haze low behind the building: a hint of city beyond the plaza. */
const GLOW: [number, number, number] = [0.006, 0.005, 0.004];

export const FOG_DENSITY = 0.008;
export const SKY_RADIUS = 420;
/** Above every other render order in the scene (the highest is 21, the aquarium's glass). */
const SKY_LAST = 1000;

const color = (rgb: readonly [number, number, number]) => new Color().setRGB(...rgb, LinearSRGBColorSpace);

/** Sky dome and fog. The Moon, the clouds and the falling stars are the dome's own (night/sky.ts). */
export function Atmosphere() {
  const [moon] = useState(createMoonMap);
  useEffect(() => () => moon.dispose(), [moon]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        name: "sky",
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        uniforms: {
          ...nightUniforms,
          tMoon: { value: moon },
          uZenith: { value: color(SKY.zenith) },
          uMiddle: { value: color(SKY.middle) },
          uHorizon: { value: color(SKY.horizon) },
          uGlow: { value: color(GLOW) },
          uGlowDirection: { value: new Vector3(0, 0, -1) },
          uCity: { value: color([...CITY_HAZE]) },
        },
        side: BackSide,
        depthWrite: false,
        fog: false,
        // A dark gradient this large bands on an 8-bit display without it.
        dithering: true,
      }),
    [moon],
  );
  const fogColor = useMemo(() => color(FOG), []);
  const dome = useRef<Mesh>(null);

  // The sky goes with the camera: on a floor, sixty metres up and more, it would otherwise be
  // looked at from outside its own dome.
  useFrame(({ camera }) => {
    dome.current?.position.copy(camera.position);
  });

  return (
    <>
      <color attach="background" args={[fogColor]} />
      <fogExp2 attach="fog" args={[fogColor, FOG_DENSITY]} />
      {/* Last of the opaque scene, before anything transparent (glass, glows): indoors most of
          the screen is already covered, and the sky is only drawn in the windows. Every material
          that writes no depth is transparent, so none of it is painted over. */}
      <mesh ref={dome} material={material} scale={SKY_RADIUS} renderOrder={SKY_LAST} frustumCulled={false}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>
    </>
  );
}
