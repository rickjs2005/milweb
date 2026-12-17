"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BackSide, Color, LinearSRGBColorSpace, ShaderMaterial, Vector3, type Mesh } from "three";
import { CITY_HAZE } from "@/game/world/city/district";

/**
 * Scene-linear radiances. The night is near-black, never blue, and everywhere darker than
 * concrete lit by the sky alone — so the building stands out of it as the lighter mass.
 */
const ZENITH: [number, number, number] = [0.0012, 0.0013, 0.0017];
const HORIZON: [number, number, number] = [0.0058, 0.0058, 0.0066];
/** Faint haze low behind the building: a hint of city beyond the plaza. */
const GLOW: [number, number, number] = [0.006, 0.005, 0.004];

export const FOG_DENSITY = 0.008;
export const SKY_RADIUS = 420;
/** Above every other render order in the scene (the highest is 21, the aquarium's glass). */
const SKY_LAST = 1000;

const color = (rgb: [number, number, number]) => new Color().setRGB(...rgb, LinearSRGBColorSpace);

const VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
	vDirection = position;
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
	// On the far plane, behind everything: drawn after the opaque scene, it is only worked out
	// where nothing stands in front of it (the depth test throws the rest away before shading).
	gl_Position.z = gl_Position.w;
}
`;

const FRAGMENT = /* glsl */ `
#include <common>
#include <dithering_pars_fragment>
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uGlowDirection;
uniform vec3 uCity;
varying vec3 vDirection;
void main() {
	vec3 direction = normalize( vDirection );
	float height = clamp( direction.y, 0.0, 1.0 );
	vec3 sky = mix( uHorizon, uZenith, pow( height, 0.42 ) );
	float towards = clamp( dot( normalize( vec3( direction.x, 0.0, direction.z ) + 1e-5 ), uGlowDirection ) * 0.5 + 0.5, 0.0, 1.0 );
	sky += uGlow * pow( 1.0 - height, 6.0 ) * towards * towards;
	// The city's own light in the air, low all the way round: where the district ends, it is this.
	sky = mix( sky, uCity, pow( 1.0 - height, 10.0 ) );
	gl_FragColor = vec4( sky, 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <dithering_fragment>
}
`;

/** Sky dome and fog. The fog is the horizon's colour, so the ground dissolves into the sky. */
export function Atmosphere() {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        name: "sky",
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          uZenith: { value: color(ZENITH) },
          uHorizon: { value: color(HORIZON) },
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
    [],
  );
  const fogColor = useMemo(() => color(HORIZON), []);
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
