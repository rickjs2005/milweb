"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import manifest from "@/game/world/exterior/manifest.json";
import { nightLink } from "@/game/world/night/night";
import { Trees } from "./Trees";
import { WingGlazing } from "./WingGlazing";

type Rgb = [number, number, number];

/**
 * React host of what the façade has beyond the baked stone: the glass of the wing and the
 * trees of the allée. All of it lives in plain classes.
 */
export function Facade() {
  const [glazing] = useState(() => new WingGlazing(manifest.lightColor.light_interior as Rgb));
  const [trees] = useState(() => new Trees(manifest.lightColor.light_cove as Rgb));

  useEffect(
    () => () => {
      glazing.dispose();
      trees.dispose();
    },
    [glazing, trees],
  );

  useFrame(() => trees.update(nightLink.seconds));

  return (
    <>
      <primitive object={glazing.mesh} />
      <primitive object={trees.mesh} />
    </>
  );
}
