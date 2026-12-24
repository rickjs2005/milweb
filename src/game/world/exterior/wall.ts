import { BufferGeometry, Mesh, Vector3, type BufferAttribute, type Material, type Object3D } from "three";
import { HQ } from "@/game/world/layout";
import { MONOGRAM, SLAB } from "@/game/world/layout/massing";

/**
 * The wall that carries the monogram.
 *
 * In the asset it is steel, one primitive with the vestibule and the lifts' cabins. Outdoors, at
 * night, that made it disappear: metal has no light of its own to give back, only what it
 * reflects, and what this wall reflects is a black sky. So as the building is put up its triangles
 * are taken out of the steel's and given to a surface of their own — graphite concrete, matt, with
 * the building's own baked light on it — and lamps at its foot wash it from below. Its outline,
 * its depth, its edge of light and the monogram are the asset's, untouched.
 */
export const WALL_FINISH = {
  /** Scene-linear: a third of the arch's pale stone, a little warm. */
  albedo: [0.128, 0.12, 0.111],
  roughness: 0.88,
  reflections: 0.35,
} as const;

/**
 * Its light, in the lightmap's own measure (irradiance over pi). Three wide beams set in the
 * terrace at its foot, that run into one another, and the glow of the city on the whole of it:
 * that is what draws its top against the sky.
 */
export const WALL_LIGHT = {
  /** Where the lamps are, across. The wall is seen from 18 to 27, right of the arch. */
  lamps: [19.7, 22.55, 25.4],
  colour: [1, 0.83, 0.63],
  /** How bright a beam is at its brightest, and how high it carries (metres: the near part, the far part). */
  level: 0.92,
  near: 3.2,
  far: 9.5,
  /** Half the width of a beam at the lamp, and how much it opens per metre of height. */
  width: 0.76,
  spread: 0.27,
  /** The city's glow on it, at the foot and at the summit. */
  glow: { foot: 0.13, summit: 0.104, colour: [1, 0.91, 0.81] },
  /** What the strokes of the monogram give back to the concrete behind them: their own orange, a hand round. */
  mark: { level: 0.22, reach: 0.32, colour: [1, 0.2, 0.03] },
} as const;

/** The joints between its panels, in metres each way: at 5.4 m the monogram sits inside one course. */
const PANEL = 5.4;

const float = (value: number) => value.toFixed(4);
const vec3 = (rgb: readonly number[]) => `vec3( ${rgb.map(float).join(", ")} )`;
const strokes = MONOGRAM.length - 1;

/**
 * The inner faces of the two triangles, which look down and in: the arch's pale stone and the dark
 * stone under the wing's eave. The lines of light set into them are baked, but as thin as they are
 * the bake gives the faces themselves little; this is what of it a visitor would see on the stone.
 * In the lightmap's measure, brightest along the line and gone at the glass.
 */
export const REVEAL_LIGHT = { arch: 0.62, wing: 1.5, colour: [1, 0.86, 0.68] } as const;

export const REVEAL_PARS = /* glsl */ `
	vec3 archReveal( vec3 at, vec3 n ) {
		if ( at.z < 0.02 || at.z > ${float(HQ.arch.frontZ + 0.05)} || n.y > - 0.3 || at.y > ${float(HQ.slab.summitY)} || at.y < ${float(HQ.podium.height)} ) return vec3( 0.0 );
		#if ARCH_KIND == 0
			float off = abs( at.z - ${float(HQ.arch.frontZ - 0.36)} );
			float level = ${float(REVEAL_LIGHT.arch)} * ( 0.25 + 0.75 * exp( - off * 1.7 ) );
		#else
			if ( at.x > ${float(HQ.wing.east)} ) return vec3( 0.0 );
			float level = ${float(REVEAL_LIGHT.wing)} * ( 0.3 + 0.7 * smoothstep( 0.0, ${float(HQ.wing.eaveZ)}, at.z ) );
		#endif
		return ${vec3(REVEAL_LIGHT.colour)} * level;
	}
`;

/** The surface of the wall, for archShader.ts: its concrete, and the light of its lamps. */
export const WALL_PARS = /* glsl */ `
	const vec2 archMark[ ${MONOGRAM.length} ] = vec2[ ${MONOGRAM.length} ]( ${MONOGRAM.map(([x, y]) => `vec2( ${float(x)}, ${float(y)} )`).join(", ")} );

	// Graphite concrete, cast against rough boards: large panels with a hair of a joint between
	// them, the grain of the boards along them, a fine sand in it. Close by it is a material; from
	// the plaza the sand and the ties are smaller than a pixel, and it is a plain, quiet wall.
	void archWall( vec2 st, vec2 px, out float tone, out float rough ) {
		vec2 q = st / ${float(PANEL)};
		vec2 id = floor( q );
		vec2 local = fract( q ) * ${float(PANEL)};
		float joint = archGrid( local, vec2( ${float(PANEL)} ), 0.007, px );
		float pxMax = max( px.x, px.y );
		// Four ties to a panel, near its corners.
		vec2 corner = min( local, ${float(PANEL)} - local );
		float tie = clamp( ( 0.03 + 0.5 * pxMax - length( corner - 0.9 ) ) / max( pxMax, 0.004 ), 0.0, 1.0 ) * clamp( 1.4 - pxMax / 0.05, 0.0, 1.0 );
		float panel = archHash( id + 41.7 );
		float cloud = archNoise( st * vec2( 0.42, 0.55 ) + panel * 9.0 ) * 0.6 + archNoise( st * vec2( 1.5, 2.1 ) + 13.0 ) * 0.4;
		// What is too fine to be seen from where one is, is not worked out either.
		float boardFade = clamp( 1.5 - px.y / 0.07, 0.0, 1.0 );
		float boards = 0.5;
		if ( boardFade > 0.0 ) {
			float board = floor( st.y / 0.18 );
			float grain = archNoise( vec2( st.x * 1.3 + archHash( vec2( board, 3.0 ) ) * 50.0, st.y * 26.0 ) );
			boards = archHash( vec2( board, id.x ) ) * 0.5 + grain * 0.5;
		}
		float sandFade = clamp( 1.3 - pxMax / 0.012, 0.0, 1.0 );
		float sand = 0.5;
		if ( sandFade > 0.0 ) sand = archNoise( st * 130.0 );
		tone = 1.0 + ( panel - 0.5 ) * 0.07 + ( cloud - 0.5 ) * 0.22 + ( boards - 0.5 ) * 0.13 * boardFade + ( sand - 0.5 ) * 0.16 * sandFade;
		tone *= 1.0 - 0.55 * joint - 0.45 * tie;
		rough = ( cloud - 0.5 ) * 0.1 + ( boards - 0.5 ) * 0.06 * boardFade + joint * 0.08;
	}

	vec3 archWallLight( vec3 at ) {
		float up = max( at.y - ${float(HQ.podium.height)}, 0.0 );
		float summit = clamp( up / ${float(HQ.slab.summitY - HQ.podium.height)}, 0.0, 1.0 );
		vec3 light = ${vec3(WALL_LIGHT.glow.colour)} * mix( ${float(WALL_LIGHT.glow.foot)}, ${float(WALL_LIGHT.glow.summit)}, summit );
		if ( abs( at.z - ${float(HQ.slab.frontZ)} ) > 0.05 ) return light;

		// A beam is as bright as it is narrow, and there is none of it in the last hand of wall, under
		// the lamp's own edge.
		float wide = ${float(WALL_LIGHT.width)} + ${float(WALL_LIGHT.spread)} * up;
		float carry = ( 0.58 * exp( - up / ${float(WALL_LIGHT.near)} ) + 0.42 * exp( - up / ${float(WALL_LIGHT.far)} ) ) * smoothstep( 0.0, 0.5, up );
		float beams = 0.0;
		${WALL_LIGHT.lamps.map((x) => `beams += exp( - pow( ( at.x - ${float(x)} ) / wide, 2.0 ) );`).join("\n\t\t")}
		// Where two of them meet the sum is held down: one wash, not three with bright seams.
		beams = beams / ( 1.0 + 0.28 * beams );
		light += ${vec3(WALL_LIGHT.colour)} * ${float(WALL_LIGHT.level)} * beams * carry * ( 0.75 + 0.5 * exp( - up * 0.35 ) );

		// The monogram stands a hand proud of the wall: a short shadow under each stroke, from the
		// lamps below it above, and the baked light of the strokes themselves round it.
		if ( at.x > ${float(HQ.monogram.centerX - HQ.monogram.width / 2 - 1)} && at.y > ${float(HQ.monogram.centerY - HQ.monogram.height / 2 - 1)} && at.y < ${float(HQ.monogram.centerY + HQ.monogram.height / 2 + 1)} ) {
			vec2 p = at.xy - vec2( 0.0, 0.1 );
			float near = 1e3;
			for ( int i = 0; i < ${strokes}; i ++ ) {
				vec2 a = archMark[ i ];
				vec2 b = archMark[ i + 1 ] - a;
				vec2 c = p - a;
				near = min( near, length( c - b * clamp( dot( c, b ) / dot( b, b ), 0.0, 1.0 ) ) );
			}
			light *= 1.0 - 0.6 * ( 1.0 - smoothstep( ${float(HQ.monogram.stroke * 0.5)}, ${float(HQ.monogram.stroke * 0.5 + 0.2)}, near ) );
			light += ${vec3(WALL_LIGHT.mark.colour)} * ${float(WALL_LIGHT.mark.level)} * exp( - max( near - ${float(HQ.monogram.stroke * 0.5)}, 0.0 ) / ${float(WALL_LIGHT.mark.reach)} );
		}
		return light;
	}
`;

/** Steel west of this, at the front, is the vestibule's; east of it and in front of the lobby's glass, the wall's. */
const FOOT = Math.min(...SLAB.map(([x]) => x)) - 0.05;

/** True for the middle of a triangle of the wall: its front, its edge to the east, its two tops and its back. */
export function onWall({ x, y, z }: { readonly x: number; readonly y: number; readonly z: number }): boolean {
  const { slab, reception, podium } = HQ;
  const front = x > FOOT && Math.abs(z - slab.frontZ) < 0.02;
  const edge = x > slab.east - 0.05;
  const over = x > FOOT && y > reception.ceiling + 0.6;
  const behind = x > FOOT && z < podium.backZ + 0.05;
  return front || edge || over || behind;
}

/**
 * Takes the wall's triangles out of the mesh drawn with `steel` and returns them as a mesh of
 * their own, beside it. The two share every attribute: only the index is new. Null when the asset
 * has none (another building).
 */
export function cutWall(root: Object3D, steel: Material): Mesh | null {
  const found: Mesh[] = [];
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (mesh.isMesh && mesh.material === steel) found.push(mesh);
  });
  root.updateMatrixWorld(true);
  const middle = new Vector3();
  const corner = new Vector3();
  for (const mesh of found) {
    const { geometry } = mesh;
    const position = geometry.getAttribute("position") as BufferAttribute;
    const count = geometry.index ? geometry.index.count : position.count;
    const wall: number[] = [];
    const rest: number[] = [];
    for (let at = 0; at < count; at += 3) {
      const triangle = [0, 1, 2].map((step) => (geometry.index ? geometry.index.getX(at + step) : at + step));
      middle.set(0, 0, 0);
      for (const index of triangle) middle.add(corner.fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld));
      (onWall(middle.divideScalar(3)) ? wall : rest).push(...triangle);
    }
    if (wall.length === 0 || rest.length === 0) continue;
    const part = new BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) part.setAttribute(name, attribute);
    part.setIndex(wall);
    geometry.setIndex(rest);
    part.computeBoundingSphere();
    const cut = new Mesh(part);
    cut.name = "HQ_Wall";
    cut.position.copy(mesh.position);
    cut.quaternion.copy(mesh.quaternion);
    cut.scale.copy(mesh.scale);
    mesh.parent?.add(cut);
    cut.updateMatrixWorld(true);
    return cut;
  }
  return null;
}
