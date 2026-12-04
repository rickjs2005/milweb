"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { CityDistrict } from "./CityDistrict";

/** After the camera has moved for this frame; the city only needs the clock. */
const CITY_PRIORITY = -1;

/** React host of the city around the headquarters. All of it lives in CityDistrict. */
export function City() {
  const [district] = useState(() => new CityDistrict());

  useEffect(() => () => district.dispose(), [district]);

  useFrame((state) => {
    district.update(state.clock.elapsedTime, state.size.height * state.viewport.dpr);
  }, CITY_PRIORITY);

  return <primitive object={district.root} />;
}
