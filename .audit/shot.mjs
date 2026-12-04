// Review capture: node .audit/shot.mjs --out=.audit/x.png [--url=] [--size=1440x810] [--dpr=1]
//   [--mobile] [--phase=ready] [--enter] [--delay=500] [--gpu] [--eval="js"] [--keys=ArrowRight,ArrowRight]
//   [--clean] hides the interface, for stills of the scene alone
//   [--play] [--tour] [--character=nina] [--hold=KeyW:2000,ShiftLeft+KeyW:1500]
//   ["--do=hold:ShiftLeft+KeyW:6500;drag:-400,0;wheel:300;wait:800;click:menu-toggle"] runs a
//   sequence of real inputs in order (drag is in CSS pixels from the middle of the scene)
//   down:KeyD / up:KeyD leave keys held (down:KeyD;wait:1300 photographs a walk from the side)
//   goto:x,z[,run] steers the character there with the keys, reading its position from the HUD
//   (only while the view is still the one play starts with: W is -z, D is +x); holds are timed
//   and land somewhere a little different on every run, goto does not
// --gpu opens system Chrome with the real GPU (the only way to judge art and frame rate).
import { chromium } from "@playwright/test";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...value] = arg.replace(/^--/, "").split("=");
    return [key, value.join("=") || "1"];
  }),
);

const [width, height] = (args.size ?? "1440x810").split("x").map(Number);
const gpu = args.gpu === "1";
const mobile = args.mobile === "1";

const browser = await chromium.launch(
  gpu
    ? {
        channel: "chrome",
        headless: false,
        args: ["--window-position=0,0", `--window-size=${width + 40},${height + 140}`],
      }
    : { headless: true },
);
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: Number(args.dpr ?? 1),
  isMobile: mobile,
  hasTouch: mobile,
  reducedMotion: args.reduced === "1" ? "reduce" : "no-preference",
});
const page = await context.newPage();
page.on("console", (message) => {
  if (message.type() === "error" || message.type() === "warning") {
    console.log(`[${message.type()}]`, message.text().slice(0, 600));
  }
});
page.on("pageerror", (error) => console.log("[pageerror]", error.message));

if (args.nowebgl) {
  // Same trick as the e2e helper: every WebGL context request fails.
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) {
      return String(type).includes("webgl") ? null : original.call(this, type, ...rest);
    };
  });
}
await page.goto(args.url ?? "http://localhost:3210/");
if (args.phase) {
  await page.waitForSelector(`main[data-phase="${args.phase}"]`, { timeout: 180_000 });
}
// --enter stops at the character selection; --play goes on into the game; --tour into the views.
if (args.enter || args.play || args.tour) {
  await page.waitForSelector('main[data-phase="ready"]', { timeout: 180_000 });
  await page.keyboard.press("Enter");
  await page.waitForSelector('main[data-phase="select"]', { timeout: 30_000 });
  if (args.character) await page.click(`[data-testid="character-${args.character}"]`);
  if (args.play) {
    await page.waitForTimeout(600);
    await page.click('[data-testid="start-playing"]');
    await page.waitForSelector('main[data-phase="playing"]', { timeout: 30_000 });
  } else if (args.tour) {
    await page.waitForTimeout(600);
    await page.click('[data-testid="open-tour"]');
    await page.waitForSelector('main[data-phase="tour"]', { timeout: 30_000 });
  }
}
// --hold=KeyW:2000,ShiftLeft+KeyW:1500 holds keys for a while (the game reads physical codes).
for (const step of (args.hold ?? "").split(",").filter(Boolean)) {
  const [combo, ms] = step.split(":");
  const keys = combo.split("+");
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForTimeout(Number(ms ?? 1000));
  for (const key of keys.reverse()) await page.keyboard.up(key);
}
/** Walks (or runs) to a point on the ground and waits for the character to come to rest. */
async function steerTo(x, z, run) {
  const where = () =>
    page.evaluate(() => {
      const data = document.querySelector('[data-testid="play-hud"]').dataset;
      const [px, , pz] = data.position.split(",").map(Number);
      return { x: px, z: pz, speed: Number(data.speed), yaw: Number((data.camera ?? "0").split(",")[0]) };
    });
  const held = new Set();
  const hold = async (wanted) => {
    for (const key of [...held]) {
      if (!wanted.has(key)) {
        await page.keyboard.up(key);
        held.delete(key);
      }
    }
    for (const key of wanted) {
      if (!held.has(key)) {
        await page.keyboard.down(key);
        held.add(key);
      }
    }
  };
  const deadline = Date.now() + 45_000;
  let arrived = false;
  while (Date.now() < deadline) {
    const at = await where();
    const dx = x - at.x;
    const dz = z - at.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.12) {
      arrived = true;
      break;
    }
    const wanted = new Set();
    // The keys are relative to the camera: with yaw 0 it looks along -z (W is -z, D is +x).
    const yaw = at.yaw ?? 0;
    const ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    const aside = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    if (ahead > 0.06) wanted.add("KeyW");
    if (ahead < -0.06) wanted.add("KeyS");
    if (aside > 0.06) wanted.add("KeyD");
    if (aside < -0.06) wanted.add("KeyA");
    if (run && distance > 3) wanted.add("ShiftLeft");
    await hold(wanted);
    // Close in, tap rather than hold: at a walk the HUD's five readings a second are 35 cm apart.
    if (distance < 0.6) {
      await page.waitForTimeout(60);
      await hold(new Set());
      await page.waitForTimeout(350);
    } else {
      await page.waitForTimeout(60);
    }
  }
  await hold(new Set());
  await page.waitForTimeout(700);
  const at = await where();
  console.log(`goto ${x},${z} → ${at.x.toFixed(2)},${at.z.toFixed(2)}${arrived ? "" : " (did not get there)"}`);
}

for (const action of (args.do ?? "").split(";").filter(Boolean)) {
  const [verb, ...rest] = action.split(":");
  if (verb === "goto") {
    const [x, z, run] = rest[0].split(",");
    await steerTo(Number(x), Number(z), run === "run");
  } else if (verb === "hold") {
    const keys = rest[0].split("+");
    for (const key of keys) await page.keyboard.down(key);
    await page.waitForTimeout(Number(rest[1] ?? 1000));
    for (const key of keys.reverse()) await page.keyboard.up(key);
  } else if (verb === "down" || verb === "up") {
    // Keys left down are still down when the picture is taken: a stride caught mid-air.
    for (const key of rest[0].split("+")) await page.keyboard[verb](key);
  } else if (verb === "drag") {
    const [dx, dy] = rest[0].split(",").map(Number);
    // The right button: the left one hands the mouse to the scene (see bindPointerLook).
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(width / 2 + dx, height / 2 + dy, { steps: 16 });
    await page.mouse.up({ button: "right" });
  } else if (verb === "move") {
    // move:x,y puts a free mouse over a point of the page (CSS pixels): what hovering shows.
    const [mx, my] = rest[0].split(",").map(Number);
    await page.mouse.move(mx, my, { steps: 8 });
  } else if (verb === "wheel") {
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.wheel(0, Number(rest[0]));
  } else if (verb === "wait") {
    await page.waitForTimeout(Number(rest[0]));
  } else if (verb === "click") {
    await page.click(`[data-testid="${rest[0]}"]`);
  } else if (verb === "press") {
    await page.keyboard.press(rest[0]);
  } else if (verb === "snap") {
    // A picture in the middle of the sequence: snap:.audit/x.png
    await page.screenshot({ path: rest.join(":") });
    console.log("snap", rest.join(":"), JSON.stringify(await page.evaluate(() => ({ ...(document.querySelector('[data-testid="play-hud"]')?.dataset ?? {}) }))).slice(0, 260));
  } else if (verb === "until") {
    // until:place=projects — waits for the HUD to say so (30 s at most)
    const [key, value] = rest[0].split("=");
    await page.waitForFunction(([k, v]) => document.querySelector('[data-testid="play-hud"]')?.dataset[k] === v, [key, value], { timeout: 30_000 }).catch(() => console.log("until: gave up on", rest[0]));
  } else {
    console.log("unknown action", action);
  }
}
for (const key of (args.keys ?? "").split(",").filter(Boolean)) {
  await page.keyboard.press(key);
  await page.waitForTimeout(Number(args.keydelay ?? 2500));
}
if (args.eval) console.log("eval →", JSON.stringify(await page.evaluate(args.eval)));
if (args.clean) {
  await page.addStyleTag({
    content:
      '[data-testid="tour-overlay"], [data-testid="character-select"], [data-testid="play-hud"], [data-testid="touch-stick"], [data-scrim] { visibility: hidden !important; }',
  });
}
await page.waitForTimeout(Number(args.delay ?? 500));
await page.screenshot({ path: args.out ?? ".audit/shot.png" });
console.log("saved", args.out ?? ".audit/shot.png", JSON.stringify(await page.evaluate(() => {
  const main = document.querySelector("main[data-phase]");
  const hud = document.querySelector('[data-testid="play-hud"]');
  return main ? { ...main.dataset, ...(hud ? { hud: { ...hud.dataset } } : {}) } : null;
})));
await browser.close();
