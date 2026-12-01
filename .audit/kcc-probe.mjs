// Why did a character that WALKED down the stairs end up a hand above the plaza?
// The controller of RapierCharacterBody alone, on a ramp like the stairs' and flat ground:
// Rapier calls a body "grounded" with a few centimetres of air under it, and a grounded body is
// asked for no vertical movement, so it kept the air. `--settle` is the cure that went into
// RapierCharacterBody.move: while grounded, the air under the capsule is closed.
//   node .audit/kcc-probe.mjs [--speed=1.75] [--from=4] [--settle] [--trace]
//   --speed negative walks towards the terrace (start it on the plaza: --from=12)
import RAPIER from "@dimforge/rapier3d-compat";

const arg = (name, fallback) => {
  const found = process.argv.find((item) => item === `--${name}` || item.startsWith(`--${name}=`));
  if (!found) return fallback;
  const [, value] = found.split("=");
  return value === undefined ? true : Number(value);
};
const speed = arg("speed", 1.75);
const from = arg("from", 4);
const settle = arg("settle", false);
const trace = arg("trace", false);

await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
world.timestep = 1 / 60;

// Ground: top at y = 0. Podium: top at 0.9, front at z 6.3. Ramp: from there down to z 8.55.
const H = 0.9;
const run = 2.25;
const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
world.createCollider(RAPIER.ColliderDesc.cuboid(160, 0.5, 140).setTranslation(0, -0.5, 60), fixed);
world.createCollider(RAPIER.ColliderDesc.cuboid(27, 0.95, 16.65).setTranslation(0, -0.05, -10.35), fixed);
const pitch = Math.atan2(H, run);
const thickness = 0.1;
const normal = [0, Math.cos(pitch), Math.sin(pitch)];
world.createCollider(
  RAPIER.ColliderDesc.cuboid(9, thickness, Math.hypot(H, run) / 2)
    .setTranslation(0, H / 2 - normal[1] * thickness, 6.3 + run / 2 - normal[2] * thickness)
    .setRotation({ x: Math.sin(pitch / 2), y: 0, z: 0, w: Math.cos(pitch / 2) }),
  fixed,
);

const CAPSULE = { radius: 0.32, height: 1.7, skin: 0.02 };
const SETTLE = { reach: 0.4, slack: 0.004 };
const startY = from < 6.3 ? H : 0;
const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, startY, from));
const collider = world.createCollider(
  RAPIER.ColliderDesc.capsule(CAPSULE.height / 2 - CAPSULE.radius, CAPSULE.radius).setTranslation(0, CAPSULE.height / 2 + CAPSULE.skin, 0),
  body,
);
const controller = world.createCharacterController(CAPSULE.skin);
controller.setUp({ x: 0, y: 1, z: 0 });
controller.setApplyImpulsesToDynamicBodies(false);
controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
controller.setMinSlopeSlideAngle((60 * Math.PI) / 180);
controller.enableAutostep(0.14, 0.2, false);
controller.enableSnapToGround(0.35);
world.step();

let grounded = true;
let vy = 0;
const dt = 1 / 60;
const seconds = 8;
const last = { min: Infinity, max: -Infinity, dz: 0, steps: 0, airborne: 0 };
for (let step = 0; step < 60 * seconds; step += 1) {
  if (grounded) vy = 0;
  else vy = Math.max(-30, vy - 24 * dt);
  controller.computeColliderMovement(collider, { x: 0, y: vy * dt, z: speed * dt });
  const moved = controller.computedMovement();
  const nowGrounded = controller.computedGrounded();
  const at = body.translation();
  let dy = moved.y;
  if (settle && nowGrounded) {
    const centre = collider.translation();
    const hit = world.castShape(
      { x: centre.x + moved.x, y: centre.y + dy, z: centre.z + moved.z },
      collider.rotation(),
      { x: 0, y: -1, z: 0 },
      collider.shape,
      0,
      SETTLE.reach,
      true,
      undefined,
      undefined,
      collider,
      body,
    );
    if (hit) {
      const air = hit.time_of_impact - CAPSULE.skin;
      if (air > SETTLE.slack) dy -= air;
    }
  }
  body.setNextKinematicTranslation({ x: at.x + moved.x, y: at.y + dy, z: at.z + moved.z });
  if (grounded || nowGrounded) vy = 0;
  grounded = nowGrounded;
  world.step();
  const now = body.translation();
  if (!grounded) last.airborne += 1;
  if (step >= 60 * (seconds - 3)) {
    last.min = Math.min(last.min, now.y);
    last.max = Math.max(last.max, now.y);
    last.dz += moved.z;
    last.steps += 1;
  }
  if (trace && step % 12 === 0) console.log(`z ${now.z.toFixed(2)}  y ${now.y.toFixed(3)}  grounded ${grounded}`);
}
const end = body.translation();
console.log(
  `speed ${speed} from z ${from}${settle ? ", settling" : ""}: ends at z ${end.z.toFixed(2)} y ${end.y.toFixed(4)}; ` +
    `last 3 s y ${last.min.toFixed(4)}..${last.max.toFixed(4)} at ${(last.dz / last.steps / dt).toFixed(3)} m/s; ` +
    `${last.airborne} steps off the ground`,
);
