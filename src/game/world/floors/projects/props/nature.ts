import { AdditiveBlending, BufferAttribute, Color, DoubleSide, Group, IcosahedronGeometry, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, Vector4, type MeshStandardMaterial } from "three";
import { paintedTexture } from "@/game/world/text";
import { box, clamp01, disc, ease, glow, letGo, many, noise, PLINTH, shapeOf, smooth, solid, standing, stuff, type PropContext, type StageProp } from "./kit";

/** Land on the plinth: how high it is at a place (0 to 1 across, 0 at the panel to 1 at the visitor), and its colour there. */
type Land = (u: number, v: number) => number;
const ridge = (u: number, v: number, seed: number): number =>
  0.5 * Math.sin(u * 9 + seed) * Math.cos(v * 3.4 + seed * 1.7) + 0.32 * Math.sin(u * 17 + v * 5 + seed * 2.3) + 0.18 * Math.sin(u * 31 - v * 9 + seed * 3.1);

function land(height: Land, low: string, high: string, across = 96, deep = 18): Mesh<PlaneGeometry> {
  const geometry = new PlaneGeometry(PLINTH.half * 2, PLINTH.depth, across, deep).rotateX(-Math.PI / 2).translate(0, 0, PLINTH.depth / 2);
  const mesh = new Mesh(geometry, stuff("#ffffff", 0.95, 0, { flat: true, vertex: true }));
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(geometry.getAttribute("position").count * 3), 3));
  shape(mesh, height, low, high);
  return mesh;
}
/** @param snow its high colour is only of its top (a peak's), and not of every rise */
function shape(mesh: Mesh<PlaneGeometry>, height: Land, low: string, high: string, snow = false): void {
  const at = mesh.geometry.getAttribute("position");
  const paint = mesh.geometry.getAttribute("color");
  const [a, b, c] = [new Color(low), new Color(high), new Color()];
  for (let index = 0; index < at.count; index += 1) {
    const u = at.getX(index) / (PLINTH.half * 2) + 0.5;
    const v = at.getZ(index) / PLINTH.depth;
    const y = Math.max(0.004, height(u, v));
    at.setY(index, y);
    c.copy(a).lerp(b, clamp01((snow ? (y > 0.56 ? 0.3 + (y - 0.56) * 3 : y * 0.4) : y / 0.42) + (noise(index) - 0.5) * 0.12));
    paint.setXYZ(index, c.r, c.g, c.b);
  }
  at.needsUpdate = paint.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

/** TERRAL: the hills go on out of the picture; the bean over them, dried, roasted, ground; and the cup it ends in. */
export function relief({ load, calm }: PropContext): StageProp {
  const root = new Group();
  const hills: Land = (u, v) => 0.05 + (0.44 + 0.34 * ridge(u, v, 1.3)) * (1 - v * 0.82) * (0.62 + 0.38 * Math.sin(u * Math.PI));
  const slopes = land(hills, "#0f1a0b", "#3d5220");
  root.add(slopes);
  // Rows of coffee along the slopes.
  const rows = [];
  for (let index = 0; index < 190; index += 1) {
    const u = 0.03 + 0.94 * noise(index * 3 + 1);
    const v = 0.24 + 0.7 * noise(index * 5 + 2);
    rows.push({ x: (u - 0.5) * PLINTH.half * 2, y: hills(u, v) + 0.012, z: v * PLINTH.depth, turn: index, size: 0.6 + noise(index) * 0.8 });
  }
  const shrubs = many(new IcosahedronGeometry(0.036, 0), stuff("#22380f", 0.95, 0, { flat: true }), rows);
  root.add(shrubs);
  // The bean: an egg with the crease of a coffee bean down its face.
  const body = new SphereGeometry(0.4, 48, 36);
  const at = body.getAttribute("position");
  const p = new Vector3();
  for (let index = 0; index < at.count; index += 1) {
    p.fromBufferAttribute(at, index);
    const crease = Math.exp(-((p.x - 0.035 * Math.sin(p.y * 7)) ** 2) / 0.0016) * (p.z > 0 ? 1 : 0);
    const rough = 1 + 0.012 * Math.sin(p.y * 40 + p.x * 23) * Math.sin(p.x * 37);
    at.setXYZ(index, p.x * 0.78 * rough, p.y * 1.12 * rough, (p.z > 0 ? p.z * 0.58 : p.z * 0.74) * rough - crease * 0.075);
  }
  body.computeVertexNormals();
  const skin = stuff("#5a2f17", 0.46, 0.05);
  const bean = new Mesh(body, skin);
  root.add(bean);
  // Ground, it is a cloud of pieces.
  const crumbs = many(new IcosahedronGeometry(0.022, 0), stuff("#3a1c0d", 0.8, 0, { flat: true }), Array.from({ length: 150 }, (_, index) => ({ x: (noise(index) - 0.5) * 0.9, y: (noise(index + 200) - 0.5) * 0.8, z: (noise(index + 400) - 0.5) * 0.4, turn: index, size: 0.5 + noise(index + 9) })));
  root.add(crumbs);
  const COLOURS = [new Color("#5a2f17"), new Color("#7c8f3a"), new Color("#c9a36a"), new Color("#6b3318"), new Color("#3a1c0d"), new Color("#2a1409")];
  // What is under the bean in each chapter: the hills, then the yard it dries on, the drum's glow, the dark of the mill, the table.
  const GROUNDS = [new Color("#ffffff"), new Color("#ffffff"), new Color(7.5, 2.4, 4), new Color(1.5, 0.12, 0.4), new Color(0.7, 0.14, 0.4), new Color(9.5, 4.4, 18)];
  const HEIGHTS = [1, 1, 0.16, 0.3, 0.22, 0.1];
  const soil = slopes.material as MeshStandardMaterial;
  const cutouts = new Map<number, Mesh>();
  for (const [step, name, width, x] of [[1, "recorte-concha", 0.95, 1.35], [3, "recorte-moedor", 0.62, 1.3], [4, "recorte-xicara", 0.78, 0]] as const) {
    void load(`/portfolio/stage/${name}.webp`).then((map) => {
      if (!map) return;
      const mesh = standing(map, width, width / shapeOf(map));
      mesh.position.set(x, 0.06, 0.88);
      mesh.scale.setScalar(0.001);
      cutouts.set(step, mesh);
      root.add(mesh);
    });
  }
  let [ground, high, warm] = [0, 1.25, 0];
  return {
    root,
    update(delta, { step }, time) {
      const now = step < 0 ? 0 : step + 1;
      skin.color.lerp(COLOURS[Math.min(now, 5)]!, calm ? 1 : 1 - Math.exp(-4 * delta));
      soil.color.lerp(GROUNDS[Math.min(now, 5)]!, calm ? 1 : 1 - Math.exp(-4 * delta));
      slopes.scale.y = shrubs.scale.y = ease(slopes.scale.y, HEIGHTS[Math.min(now, 5)]!, delta, 3.6, calm);
      shrubs.visible = slopes.scale.y > 0.6;
      ground = ease(ground, step === 3 ? 1 : step === 4 ? 1.2 : 0, delta, 5, calm);
      warm = ease(warm, step === 2 ? 1 : 0, delta, 4, calm);
      high = ease(high, step === 4 ? 1.0 : 1.22, delta, 4, calm);
      skin.emissive.setRGB(0.5 * warm, 0.13 * warm, 0.02 * warm);
      bean.scale.setScalar(Math.max(0.001, 1 - clamp01(ground)));
      bean.position.set(0, high + (calm ? 0 : Math.sin(time * 0.8) * 0.018), 0.5);
      bean.rotation.set(0.1, calm ? 0.35 : Math.sin(time * 0.35) * 0.5 + 0.2, -0.36);
      crumbs.visible = ground > 0.02 && ground < 1.19;
      crumbs.position.set(0, high - Math.max(0, ground - 1) * 2.4, 0.5);
      crumbs.scale.setScalar(0.25 + clamp01(ground) * 0.85);
      crumbs.rotation.y = calm ? 0 : time * 0.4;
      for (const [at_, mesh] of cutouts) mesh.scale.setScalar(ease(mesh.scale.x, step === at_ ? 1 : 0.001, delta, 7, calm));
    },
    dispose: () => letGo(root),
  };
}

/** Rows of a crop along the plinth. */
function crop(rows: number, each: number, tall: number): Group {
  const root = new Group();
  root.add(solid(stuff("#24170d", 1), box(PLINTH.half * 2, 0.07, PLINTH.depth - 0.05, 0, 0.035, PLINTH.depth / 2)));
  const places = [];
  for (let row = 0; row < rows; row += 1) for (let n = 0; n < each; n += 1) {
    const seed = row * 97 + n;
    places.push({ x: -PLINTH.half + 0.12 + ((n + 0.5) / each) * (PLINTH.half * 2 - 0.24), y: 0.07 + tall * 0.5, z: 0.16 + (row / Math.max(1, rows - 1)) * (PLINTH.depth - 0.34), turn: seed, size: [0.8 + noise(seed) * 0.5, tall * 9 * (0.8 + noise(seed + 5) * 0.4), 0.8 + noise(seed + 9) * 0.5] as const });
  }
  root.add(many(new IcosahedronGeometry(0.062, 1), stuff("#2f5018", 0.9, 0, { flat: true }), places));
  return root;
}

/** Kavita Drones: the machine comes out of the picture and over the rows; at the quote it has landed, and waits. */
export function drone({ load, calm }: PropContext): StageProp {
  const root = new Group();
  root.add(crop(4, 30, 0.13));
  let machine: Mesh | null = null;
  void load("/portfolio/stage/recorte-drone.webp").then((map) => {
    if (!map) return;
    machine = standing(map, 2.5, 2.5 / shapeOf(map));
    machine.position.set(0.5, 0.9, 0.08);
    machine.scale.setScalar(0.6);
    root.add(machine);
  });
  const PLACES: readonly [x: number, y: number, z: number, size: number][] = [[0.9, 1.02, 0.1, 0.001], [1.0, 1.0, 0.5, 0.86], [2.16, 0.12, 0.9, 0.34], [1.5, 0.14, 0.8, 0.5]];
  return {
    root,
    update(delta, { step }, time) {
      if (!machine) return;
      const [x, y, z, size] = PLACES[Math.max(0, step + 1)] ?? PLACES[0]!;
      const pace = 2.6;
      machine.position.set(ease(machine.position.x, x, delta, pace, calm), ease(machine.position.y, y + (calm || step === 2 ? 0 : Math.sin(time * 1.5) * 0.02), delta, pace, calm), ease(machine.position.z, z, delta, pace, calm));
      machine.scale.setScalar(ease(machine.scale.x, size, delta, pace, calm));
      machine.rotation.z = calm || step === 2 ? 0 : Math.sin(time * 0.9) * 0.012;
      machine.visible = machine.scale.x > 0.01;
    },
    dispose: () => letGo(root),
  };
}

/** Kavita's other site: the same field with no machine in it, and the way from it to the company. */
export function company({ calm }: PropContext): StageProp {
  const root = new Group();
  root.add(crop(3, 26, 0.1));
  // The way across it, stone by stone: as far as one has come is lit.
  const stones = Array.from({ length: 31 }, (_, index) => ({ x: -2.25 + index * 0.15, y: 0.1, z: 0.98 }));
  root.add(many(disc(0.03, 0.02).rotateX(-Math.PI / 2), stuff("#6b665c", 0.8), stones));
  const lit = many(disc(0.034, 0.026).rotateX(-Math.PI / 2), glow("#ff4f00", 1.4), stones);
  root.add(lit);
  let come = 0;
  return {
    root,
    update(delta, { step }) {
      come = ease(come, step < 0 ? 0 : 4 + step * 9, delta, 3.4, calm);
      lit.count = Math.round(come);
      lit.visible = lit.count > 0;
    },
    dispose: () => letGo(root),
  };
}

/** Water: a short swell and the net of light under it, with rings where something touches it. */
export function water(width: number, depth: number, shallow: string, deep: string, pool = false): { mesh: Mesh<PlaneGeometry, ShaderMaterial>; touch: (x: number, z: number, now: number) => void } {
  const rings = Array.from({ length: 4 }, () => new Vector4(0, 0, -99, 0));
  const material = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFade: { value: 1 }, uSize: { value: [width, depth] }, uShallow: { value: new Color(shallow) }, uDeep: { value: new Color(deep) }, uRings: { value: rings }, uNet: { value: pool ? new Color(0.03, 0.2, 0.22) : new Color(0.16, 0.26, 0.24) }, uSpread: { value: pool ? 0 : 0.8 }, uPool: { value: pool ? 1 : 0 } },
    vertexShader: "varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform float uTime; uniform float uFade; uniform vec2 uSize; uniform vec3 uShallow; uniform vec3 uDeep; uniform vec4 uRings[4]; uniform vec3 uNet; uniform float uSpread; uniform float uPool; varying vec2 vAt;
      float net(vec2 at, float t) {
        vec2 p = mod(at * 6.2831853, 6.2831853) - 250.0; vec2 i = p; float c = 1.0;
        for (int n = 0; n < 4; n++) { float k = t * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + k) / 0.005), p.y / (cos(i.y + k) / 0.005))); }
        c = 1.17 - pow(c / 4.0, 1.4); return pow(abs(c), 8.0);
      }
      void main() {
        vec2 p = vAt * uSize; float ring = 0.0;
        for (int n = 0; n < 4; n++) { float age = uTime - uRings[n].z; if (age > 0.0 && age < 2.4) { float d = distance(p, uRings[n].xy); ring += (1.0 - smoothstep(0.0, 0.07, abs(d - age * 0.75))) * (1.0 - age / 2.4) + (1.0 - smoothstep(0.0, 0.05, abs(d - age * 0.45))) * 0.5 * (1.0 - age / 2.4); } }
        float light = clamp(net(p * 0.62, uTime * 0.5 + 23.0), 0.0, 1.0);
        vec3 c = mix(uDeep, uShallow, smoothstep(0.0, 1.0, 1.0 - vAt.y) * uSpread) + light * uNet + ring * 0.3;
        // Its edge is water's, and not a cloth's: gone well before the rectangle it is drawn on.
        vec2 from = abs(vAt - vec2(0.5, 1.0)) * vec2(2.0, 1.0);
        float edge = uPool > 0.5 ? smoothstep(1.0, 0.25, length(from + 0.05 * sin(p.yx * 5.0))) : smoothstep(0.0, 0.05, vAt.x) * smoothstep(0.0, 0.05, 1.0 - vAt.x);
        gl_FragColor = vec4(c, edge * uFade);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, toneMapped: false,
  });
  const mesh = new Mesh(new PlaneGeometry(width, depth).rotateX(-Math.PI / 2), material);
  let next = 0;
  return {
    mesh,
    touch(x, z, now) {
      rings[next]!.set(x, z, now, 0);
      next = (next + 1) % rings.length;
    },
  };
}

/** The sea of Zanzibar: a boat on it, islands to go to; and it runs down off the plinth onto the floor (Stage.ts). */
export function sea({ calm, work }: PropContext): StageProp {
  const root = new Group();
  const pool = water(PLINTH.half * 2, PLINTH.depth, "#3fa79f", "#0a3f55");
  pool.mesh.position.set(0, 0.03, PLINTH.depth / 2);
  root.add(pool.mesh);
  const hull = solid(stuff("#4a2c19", 0.75), box(0.62, 0.09, 0.16, 0, 0.05, 0), box(0.5, 0.05, 0.12, 0, -0.01, 0), box(0.14, 0.12, 0.05, 0.36, 0.09, 0, 0, 0, 0.5), box(0.12, 0.1, 0.05, -0.36, 0.08, 0, 0, 0, -0.5), box(0.02, 0.86, 0.02, 0.02, 0.48, 0));
  const canvas = new PlaneGeometry(0.62, 0.78, 6, 6);
  const at = canvas.getAttribute("position");
  for (let index = 0; index < at.count; index += 1) {
    const up = at.getY(index) / 0.78 + 0.5;
    at.setX(index, at.getX(index) * (1 - up * 0.94) + 0.14);
    at.setZ(index, 0.12 * Math.sin(Math.PI * up) * (1 - up * 0.4));
  }
  canvas.computeVertexNormals();
  const sailMaterial = stuff("#cfc3a8", 0.95);
  sailMaterial.side = DoubleSide;
  const boat = new Group();
  const sail = new Mesh(canvas, sailMaterial);
  sail.position.set(0.02, 0.56, 0);
  boat.add(hull, sail);
  root.add(boat);
  // Said's two themes have an isle each; Mabrouk's three experiences, a town, an island and a beach.
  const said = work.slug === "said-zanzibar";
  const isles = (said ? [[-1.7, 0.36], [1.75, 0.5]] : [[-1.75, 0.36], [0.1, 0.28], [1.8, 0.5]]).map(([x, z], n) => {
    const isle = new Group();
    isle.add(solid(stuff("#a8936a", 1), disc(0.42, 0.05, 0, 0, 0, 20, 0.34).rotateX(-Math.PI / 2)), many(new IcosahedronGeometry(0.1, 0), stuff("#1f3f1c", 0.95, 0, { flat: true }), Array.from({ length: 9 }, (_, index) => ({ x: (noise(index + n * 20) - 0.5) * 0.5, y: 0.1 + noise(index + 3) * 0.1, z: (noise(index + 7 + n) - 0.5) * 0.4, size: 0.6 + noise(index) * 0.9 }))));
    isle.position.set(x!, 0.045, z!);
    // The town: white houses among the trees.
    if (!said && n === 0) isle.add(solid(stuff("#e6ddca", 0.85), ...[[-0.16, 0.08, 0.1], [0.02, 0.14, 0.13], [0.17, 0.02, 0.09], [-0.03, -0.06, 0.16]].map(([a, b, h]) => box(0.11, h!, 0.1, a!, 0.03 + h! / 2, b!))));
    root.add(isle);
    return isle;
  });
  // A pin on each place the itinerary has (sim.count keeps a mark for each).
  const pins = isles.map((isle) => {
    const pin = solid(glow("#ff4f00", 1.4), new SphereGeometry(0.05, 18, 12).translate(0, 0.46, 0), box(0.012, 0.36, 0.012, 0, 0.26, 0));
    pin.visible = false;
    isle.add(pin);
    return pin;
  });
  // Where the boat goes for each place: out at sea, by one isle, by the other.
  const PORTS = said ? [[-0.9, 0.62], [0.9, 0.62]] : [[-0.7, 0.82], [-1.05, 0.66], [-0.45, 0.62], [1.1, 0.76], [-0.7, 0.82]];
  let last = 0;
  return {
    root,
    update(delta, { step, sim }, time) {
      pins.forEach((pin, index) => { pin.visible = !said && (sim.count & (1 << index)) !== 0; });
      pool.mesh.material.uniforms.uTime!.value = calm ? 4 : time;
      const [x, z] = PORTS[Math.max(0, step)] ?? PORTS[0]!;
      const before = boat.position.x;
      boat.position.set(ease(boat.position.x, x!, delta, 1.8, calm), 0.03 + (calm ? 0 : Math.sin(time * 1.1) * 0.012), ease(boat.position.z || 0.66, z!, delta, 1.8, calm));
      boat.rotation.set(calm ? 0 : Math.sin(time * 0.9) * 0.03, 0.12, calm ? 0 : Math.sin(time * 0.7) * 0.03);
      if (!calm && Math.abs(boat.position.x - before) > 0.002 && time - last > 0.55) {
        last = time;
        pool.touch(boat.position.x + PLINTH.half, PLINTH.depth - boat.position.z, time);
      }
      isles.forEach((isle, index) => isle.scale.setScalar(ease(isle.scale.x, step === (said ? index : index + 1) ? 1.25 : 1, delta, 5, calm)));
    },
    dispose: () => letGo(root),
  };
}

/** Land that changes with the stop (Serengeti: plain, peak, coast), or a folded map with its two roads (Debby). */
export function map({ calm, work }: PropContext): StageProp {
  const root = new Group();
  const safari = work.slug === "serengeti-wildlife-safaris";
  const PROFILES: readonly { height: Land; low: string; high: string }[] = safari
    ? [
        { height: (u, v) => 0.05 + 0.05 * (1 + ridge(u, v, 2.2)), low: "#5a4218", high: "#a8843a" },
        { height: (u, v) => 0.05 + 0.86 * Math.exp(-((u - 0.5) ** 2) / 0.028) * Math.exp(-((v - 0.35) ** 2) / 0.16) + 0.05 * (1 + ridge(u, v, 2.2)), low: "#241e18", high: "#c3c9cf" },
        { height: (u, v) => 0.02 + 0.26 * clamp01(0.55 - v + 0.12 * Math.sin(u * 8)) , low: "#135a66", high: "#a88f58" },
      ]
    : [{ height: (u, v) => 0.04 + 0.05 * (1 + ridge(u, v, 0.7)), low: "#22301a", high: "#4d5c2c" }, { height: (u, v) => 0.04 + 0.012 * (1 + ridge(u, v, 0.7)), low: "#1a2029", high: "#35404c" }];
  const ground = land(PROFILES[0]!.height, PROFILES[0]!.low, PROFILES[0]!.high, 72, 16);
  root.add(ground);
  // The way: dots along it, and whoever is on it.
  const way = (index: number) => { const u = index / 40; return { x: (u - 0.5) * PLINTH.half * 1.76, z: 0.62 + 0.2 * Math.sin(u * 7.5) }; };
  const dots = many(new SphereGeometry(0.016, 8, 6), glow("#ff4f00", 1.4), Array.from({ length: 41 }, (_, index) => ({ ...way(index), y: 0 })));
  root.add(dots);
  const mover = solid(glow("#ffffff", 1), new SphereGeometry(0.055, 20, 14));
  root.add(mover);
  const pins = work.steps.map((_, index) => {
    const pin = solid(stuff("#d8d2c4", 0.5), disc(0.052, 0.02, 0, 0.3, 0, 24), box(0.01, 0.28, 0.01, 0, 0.14, 0));
    const at = way(Math.round((index / Math.max(1, work.steps.length - 1)) * 34 + 3));
    pin.position.set(at.x, 0, at.z - 0.1);
    root.add(pin);
    return pin;
  });
  let [from, to, t, along] = [0, 0, 1, 3];
  const lift = (u: number, v: number) => { const a = PROFILES[from]!.height(u, v); return a + (PROFILES[to]!.height(u, v) - a) * smooth(t); };
  const settle = () => {
    const [a, b] = [PROFILES[from]!, PROFILES[to]!];
    const k = smooth(t);
    const mixed = (one: string, two: string) => `#${new Color(one).lerp(new Color(two), k).getHexString()}`;
    shape(ground, lift, mixed(a.low, b.low), mixed(a.high, b.high), safari && (k > 0.5 ? to : from) === 1);
  };
  return {
    root,
    update(delta, { step }, time) {
      const wanted = Math.max(0, Math.min(PROFILES.length - 1, step));
      if (wanted !== to) [from, to, t] = [t > 0.5 ? to : from, wanted, 0];
      if (t < 1) {
        t = calm ? 1 : Math.min(1, t + delta * 1.7);
        settle();
      }
      along = ease(along, (Math.max(0, step) / Math.max(1, work.steps.length - 1)) * 34 + 3, delta, 2.2, calm);
      const at = way(along);
      const y = lift(at.x / (PLINTH.half * 2) + 0.5, at.z / PLINTH.depth);
      mover.position.set(at.x, y + 0.07 + (calm ? 0 : Math.abs(Math.sin(time * 2.4)) * 0.02), at.z);
      dots.position.y = 0.09 + (safari && to === 1 ? 0.03 * smooth(t) : 0);
      pins.forEach((pin, index) => {
        pin.scale.setScalar(ease(pin.scale.x, index === step ? 1.35 : 1, delta, 6, calm));
        pin.position.y = lift(pin.position.x / (PLINTH.half * 2) + 0.5, pin.position.z / PLINTH.depth);
      });
    },
    dispose: () => letGo(root),
  };
}

/** Ace Diving: the wheel that takes the picture down, the ruler it goes down by, and what comes up from there. */
export function depth({ fonts, calm }: PropContext): StageProp {
  const root = new Group();
  const wheel = new Group();
  const rubber = stuff("#14181b", 0.6);
  const brass = stuff("#c79a4e", 0.3, 0.9);
  wheel.add(solid(rubber, new TorusGeometry(0.3, 0.045, 14, 44)), solid(brass, disc(0.07, 0.12, 0, 0, 0, 24), ...[0, 1, 2].map((n) => box(0.56, 0.035, 0.03, 0, 0, 0, 0, 0, (n * Math.PI) / 3))));
  wheel.position.set(1.95, 0.48, 0.92);
  root.add(wheel, solid(stuff("#1c2226", 0.7), box(0.16, 0.36, 0.16, 1.95, 0.18, 0.84)));
  // The ruler: scenic, from the surface down.
  const ruler = paintedTexture(150, 760, (ctx, w, h) => {
    ctx.fillStyle = "#f3efe6";
    ctx.font = `600 34px ${fonts.mono}`;
    for (let mark = 0; mark <= 40; mark += 1) {
      const y = 20 + (mark / 40) * (h - 40);
      ctx.fillRect(w - (mark % 10 === 0 ? 46 : 24), y - 1.5, mark % 10 === 0 ? 46 : 24, 3);
      if (mark % 10 === 0) ctx.fillText(`${mark} m`, 0, y + 12);
    }
  });
  const scale = standing(ruler, 0.52, 2.64);
  scale.position.set(-2.36, 0.12, 0.1);
  const needle = solid(glow("#ff4f00", 1.6), box(0.26, 0.022, 0.02));
  needle.position.set(-2.1, 2.66, 0.12);
  root.add(scale, needle);
  // The bed: rocks and weed.
  root.add(many(new IcosahedronGeometry(0.16, 0), stuff("#16302f", 0.95, 0, { flat: true }), Array.from({ length: 26 }, (_, index) => ({ x: (noise(index) - 0.5) * 4.3, y: 0.02 + noise(index + 3) * 0.06, z: 0.2 + noise(index + 60) * 0.85, turn: index, size: [0.5 + noise(index + 1), 0.4 + noise(index + 2) * 0.9, 0.6 + noise(index + 4) * 0.7] as const }))));
  const bubbles = many(new SphereGeometry(0.02, 8, 6), glow("#bfeff2", 0.8), Array.from({ length: 34 }, (_, index) => ({ x: (noise(index + 31) - 0.5) * 4, y: noise(index + 77) * 2.6, z: 0.3 + noise(index + 5) * 0.6, size: 0.4 + noise(index + 8) })));
  root.add(bubbles);
  let down = 0;
  return {
    root,
    deep: () => down,
    update(delta, { progress }, time) {
      down = ease(down, progress, delta, 9, calm);
      wheel.rotation.z = -down * Math.PI * 3;
      needle.position.y = 0.12 + 2.64 * (1 - (20 + down * 720) / 760);
      bubbles.position.y = calm ? 0 : ((time * 0.22) % 1) * 0.5 - 0.25;
      bubbles.visible = down > 0.03;
    },
    dispose: () => letGo(root),
  };
}

/** ALVA: the arc of the morning. A light goes along it, and the room with it. */
export function arc({ calm }: PropContext): StageProp {
  const root = new Group();
  const R = 1.28;
  const ring = new Mesh(new TorusGeometry(R, 0.018, 10, 90, Math.PI), stuff("#e9dcc4", 0.35, 0.6));
  ring.position.set(0, 0.1, 0.62);
  const sun = solid(glow("#ffd9a0", 1.6), new SphereGeometry(0.085, 24, 18));
  const halo = new Mesh(new PlaneGeometry(1.5, 1.5), new ShaderMaterial({ uniforms: { uOn: { value: 1 } }, vertexShader: "varying vec2 v; void main(){ v = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }", fragmentShader: "uniform float uOn; varying vec2 v; void main(){ float d = length(v) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.72, 0.38) * pow(max(0.0, 1.0 - d), 2.4) * uOn, 1.0); }", blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
  const marks = many(new SphereGeometry(0.026, 12, 8), stuff("#f4ead6", 0.4), Array.from({ length: 7 }, (_, index) => { const a = Math.PI * (1 - index / 6); return { x: Math.cos(a) * R, y: 0.1 + Math.sin(a) * R, z: 0.62 }; }));
  root.add(ring, marks, sun, halo, solid(stuff("#efe7d8", 0.8), box(3.2, 0.06, 0.5, 0, 0.05, 0.62)));
  let at = 0;
  return {
    root,
    update(delta, { progress }) {
      at = ease(at, progress, delta, 8, calm);
      const a = Math.PI * (1 - at);
      sun.position.set(Math.cos(a) * R, 0.1 + Math.sin(a) * R, 0.64);
      halo.position.copy(sun.position).setZ(0.66);
      (halo.material as ShaderMaterial).uniforms.uOn!.value = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, at + 0.15));
    },
    dispose: () => letGo(root),
  };
}
