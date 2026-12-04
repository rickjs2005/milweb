import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, ShapeUtils, Vector2 } from "three";
import { HASH } from "@/game/world/city/CityDistrict";
import { HQ } from "@/game/world/layout";
import { WING_GLASS, type Point2 } from "@/game/world/layout/massing";

/**
 * How far back the rooms behind the glass go, in metres: a storey's height, so that a room
 * reads as a cube of space and not as a shop window.
 */
export const ROOM_DEPTH = HQ.wing.storey;

const VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
	vec4 world = modelMatrix * vec4( position, 1.0 );
	vWorld = world.xyz;
	gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const WING_FRAGMENT = /* glsl */ `
#define STOREY ${HQ.wing.storey.toFixed(2)}
#define BAY ${HQ.wing.finSpacing.toFixed(2)}
#define FLOOR ${HQ.podium.height.toFixed(2)}
#define WEST ${HQ.wing.west.toFixed(2)}
#define DEPTH ${ROOM_DEPTH.toFixed(2)}

uniform vec3 uLamp;
uniform float uDepth;
varying vec3 vWorld;

${HASH}

void main() {
	// Smoked glass with the building's own life behind it: floors every storey, a bay between
	// each pair of stone fins, and rooms that are lit or not. Nothing is modelled back there.
	vec2 grid = vec2( ( vWorld.x - WEST ) / BAY, ( vWorld.y - FLOOR ) / STOREY );
	vec2 cell = floor( grid );
	vec2 inCell = fract( grid );
	vec2 pixel = fwidth( grid );

	float spandrel = 1.0 - smoothstep( 0.1, 0.1 + pixel.y, inCell.y );
	float mullion = 1.0 - smoothstep( 0.03, 0.03 + pixel.x, min( inCell.x, 1.0 - inCell.x ) );
	float window = ( 1.0 - spandrel ) * ( 1.0 - mullion );

	// Rooms are a few bays wide. The ground floor is a gallery, lit from end to end.
	float span = mix( 2.0, 4.0, hash( vec2( cell.y, 5.5 ) ) );
	float room = floor( cell.x / span );
	float chance = mix( 0.35, 0.7, hash( vec2( cell.y * 1.3, 9.1 ) ) );
	float lit = max( step( 1.0 - chance, hash( vec2( room, cell.y ) + 3.0 ) ), step( cell.y, 0.5 ) );
	float level = 0.2 + 0.26 * hash( vec2( room * 1.7, cell.y * 2.3 ) );

	// Light in the ceiling, as a flat pane would show it: brightest at its head, with a rail of
	// it along every lit floor. This is what the storey's average is made of, far off, and all
	// there is where the glass is drawn for a reflection (uDepth 0).
	float head = 0.45 + 0.75 * smoothstep( 0.45, 0.95, inCell.y );
	float shade = head + 0.9 * smoothstep( 0.02, 0.0, abs( inCell.y - 0.9 ) );

	// The room behind the pane is a box: as wide as its bays, a storey high over its slab, and
	// DEPTH deep. The line of sight through this point of the glass goes on until it meets one
	// of the box's faces, and what is drawn here is that face, there. So the rooms have a back,
	// a ceiling seen from the plaza and a floor seen from above, and they slide behind the
	// glass as the visitor walks. No texture, no geometry: one ray against five planes.
	if ( uDepth > 0.5 ) {
		vec3 ray = normalize( vWorld - cameraPosition );
		ray.z = min( ray.z, - 1e-3 );
		vec3 safe = mix( vec3( 1e-4 ), ray, step( vec3( 1e-4 ), abs( ray ) ) );
		vec3 lo = vec3( WEST + ceil( room * span ) * BAY, FLOOR + ( cell.y + 0.1 ) * STOREY, - DEPTH );
		vec3 hi = vec3( WEST + ceil( ( room + 1.0 ) * span ) * BAY, FLOOR + ( cell.y + 1.0 ) * STOREY, 0.0 );
		vec3 from = vec3( vWorld.xy, 0.0 );
		vec3 reach = ( mix( lo, hi, step( 0.0, safe ) ) - from ) / safe;
		vec3 hit = from + safe * min( reach.x, min( reach.y, reach.z ) );
		vec3 at = clamp( ( hit - lo ) / ( hi - lo ), 0.0, 1.0 );
		// 0 at the glass, 1 at the back wall.
		float deep = 1.0 - at.z;

		if ( reach.z <= min( reach.x, reach.y ) ) {
			// The back wall, washed from the ceiling. In some rooms it is the dark stone of the core.
			shade = mix( 0.3, 0.95, smoothstep( 0.15, 1.0, at.y ) );
			shade *= mix( 0.42, 1.0, step( 0.3, hash( vec2( room * 3.1, cell.y * 5.7 ) ) ) );
			// It is stone in panels half a bay wide, like the walls of the lobby: from close by the
			// joints give the room its scale, and from the plaza they are too fine to draw at all.
			float across = fract( ( hit.x - WEST ) / ( BAY * 0.5 ) );
			float joint = 1.0 - smoothstep( 0.008, 0.02, min( across, 1.0 - across ) * BAY * 0.5 );
			shade *= 1.0 - 0.3 * joint * clamp( 1.0 - pixel.x * BAY / 0.03, 0.0, 1.0 );
		} else if ( reach.x <= reach.y ) {
			// A wall between two rooms: dimmer the further in.
			shade = mix( 0.22, 0.62, smoothstep( 0.1, 1.0, at.y ) ) * ( 1.0 - 0.35 * deep );
		} else if ( ray.y > 0.0 ) {
			// The ceiling: dark, with one line of light along the room, a third of the way in, as in
			// the reference for the building. Further off than its width in pixels it is drawn wider
			// and fainter, so that it thins out instead of breaking into dashes.
			float off = abs( deep - 0.3 ) * DEPTH;
			float soft = 0.05 + 2.0 * pixel.y * STOREY;
			float line = ( 1.0 - smoothstep( 0.04, 0.04 + soft, off ) ) * min( 1.0, 0.09 / ( 0.04 + soft ) );
			shade = 0.16 + 0.5 / ( 1.0 + 9.0 * off * off ) + 2.2 * line;
		} else {
			// The floor: dark stone, with a little of the back wall in it.
			shade = 0.1 + 0.22 * deep;
		}
		shade *= 1.15;
	}

	vec3 frame = vec3( 0.010, 0.010, 0.011 );
	vec3 view = normalize( cameraPosition - vWorld );
	float glance = pow( 1.0 - abs( view.z ), 3.0 );
	vec3 pane = frame + vec3( 0.022, 0.024, 0.03 ) * ( 0.3 + glance );
	// What is in the room, seen through the pane: the glass still shows a little of the night.
	vec3 room_light = uLamp * level * shade + pane * 0.6;

	// Across the plaza a bay is narrower than a pixel: the floor becomes its average.
	vec3 near = mix( frame, mix( pane, room_light, lit ), window );
	vec3 row = mix( frame, mix( pane, uLamp * 0.3 * head, max( chance, step( cell.y, 0.5 ) ) ), ( 1.0 - spandrel ) * 0.94 );
	vec3 colour = mix( row, near, clamp( 1.6 - 1.6 * pixel.x, 0.0, 1.0 ) );

	gl_FragColor = vec4( colour, 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

/** A flat polygon in the plane z = `z`, facing the plaza. */
function polygonGeometry(outline: readonly Point2[], z: number): BufferGeometry {
  const contour = outline.map(([x, y]) => new Vector2(x, y));
  const triangles = ShapeUtils.triangulateShape(contour, []);
  const positions = new Float32Array(outline.length * 3);
  outline.forEach(([x, y], index) => positions.set([x, y, z], index * 3));
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setIndex(triangles.flat());
  return geometry;
}

/**
 * The glass of the wing: one polygon behind the stone fins, with the life of the building
 * drawn on it by a shader — rooms with depth, each a ray against a box. It lights nothing (the
 * baked stone round it has its own lamps) and ignores the scene's fog and lights, like the
 * city across the street.
 */
export class WingGlazing {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  constructor(lamp: readonly [number, number, number]) {
    this.mesh = new Mesh(
      polygonGeometry(WING_GLASS, 0.02),
      new ShaderMaterial({
        name: "wing-glazing",
        vertexShader: VERTEX,
        fragmentShader: WING_FRAGMENT,
        uniforms: { uLamp: { value: [...lamp] }, uDepth: { value: 1 } },
      }),
    );
    this.mesh.name = "WingGlazing";
    // The rooms have depth for the visitor's own eye. Drawn into a picture of the scene (the
    // plaza's mirror pass, a reflection probe) the glass is the flat panes it would blur into
    // anyway, at a fraction of the cost.
    const depth = this.mesh.material.uniforms.uDepth!;
    this.mesh.onBeforeRender = (renderer) => {
      depth.value = renderer.getRenderTarget() === null ? 1 : 0;
    };
  }

  /** Frees what is on the GPU; the mesh stays where React put it. */
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
