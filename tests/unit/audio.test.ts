import { describe, expect, it } from "vitest";
import { AudioEngine, TRIM } from "@/game/audio/AudioEngine";
import { FORECOURT, LAYERS, lineNearness, panOf, sceneFor, SILENCE } from "@/game/audio/soundscape";
import { Footfalls, FOOTFALLS } from "@/game/audio/steps";
import { STOP_NOTES } from "@/game/audio/voices";
import { floorById, PLACES } from "@/game/world/places";
import type { ZoneId } from "@/game/world/zones";

/** Walks a cycle from `from` to `to` in small frames and counts the feet that land. */
function walk(feet: Footfalls, gait: "walk" | "run", from: number, to: number, frames = 60): number {
  let landed = 0;
  for (let i = 0; i <= frames; i += 1) {
    const phase = from + ((to - from) * i) / frames;
    landed += feet.advance(gait, ((phase % 1) + 1) % 1);
  }
  return landed;
}

describe("footsteps", () => {
  it("land twice a cycle, half a cycle apart, at the moments measured on the characters", () => {
    for (const gait of ["walk", "run"] as const) {
      const [first, second] = FOOTFALLS[gait];
      expect(first).toBeGreaterThanOrEqual(0);
      expect(second).toBeLessThan(1);
      expect(second - first).toBeGreaterThan(0.4);
      expect(second - first).toBeLessThan(0.6);
    }
  });

  it("count one foot for each landing passed, through the end of the cycle and round again", () => {
    const feet = new Footfalls();
    expect(walk(feet, "walk", 0, 1)).toBe(2);
    // Three more laps: six more feet, wherever the count started from.
    expect(walk(feet, "walk", 1, 4, 400)).toBe(6);
    const runner = new Footfalls();
    expect(walk(runner, "run", 0.9, 1.5)).toBe(2);
  });

  it("land nothing while standing, on the first frame of a gait, or when the cycle settles backwards", () => {
    const feet = new Footfalls();
    expect(feet.advance(null, 0.5)).toBe(0);
    // Straight onto a landing mark: the first reading only says where to count from.
    expect(feet.advance("walk", FOOTFALLS.walk[0])).toBe(0);
    expect(feet.advance("walk", 0.3)).toBe(0);
    // Two cycles being blended can step the phase back a little: no foot.
    expect(feet.advance("walk", 0.25)).toBe(0);
    expect(feet.advance("walk", 0.6)).toBe(1);
    // Breaking into a run does not land a foot by itself.
    expect(feet.advance("run", 0.97)).toBe(0);
    expect(feet.advance("run", 0.05)).toBe(0);
    expect(feet.advance("run", 0.5)).toBe(1);
    feet.reset();
    expect(feet.advance("run", 0.99)).toBe(0);
  });

  it("do not lose a foot to a long frame", () => {
    const feet = new Footfalls();
    feet.advance("walk", 0.01);
    // A frame that took most of a cycle: both feet came down in it.
    expect(feet.advance("walk", 0.9)).toBe(2);
  });
});

describe("the soundscape", () => {
  const GROUND: ZoneId[] = ["grounds", "plaza", "stairs", "terrace", "portal", "reception"];

  it("keeps every level between nothing and full, everywhere", () => {
    const scenes = [SILENCE, FORECOURT, ...GROUND.map((zone) => sceneFor("ground", zone))];
    for (const place of PLACES) scenes.push(sceneFor(place, place === "ground" ? "plaza" : place), sceneFor(place, "lift"));
    for (const scene of scenes) {
      for (const layer of LAYERS) {
        expect(scene.levels[layer], `${scene.key} ${layer}`).toBeGreaterThanOrEqual(0);
        expect(scene.levels[layer], `${scene.key} ${layer}`).toBeLessThanOrEqual(1);
      }
      expect(scene.muffle).toBeGreaterThanOrEqual(0);
      expect(scene.muffle).toBeLessThanOrEqual(1);
    }
    for (const layer of LAYERS) expect(SILENCE.levels[layer]).toBe(0);
  });

  it("is the avenue and the trees outside, and next to silence past the glass", () => {
    const plaza = sceneFor("ground", "plaza");
    expect(plaza.levels.city).toBe(1);
    expect(plaza.levels.wind).toBeGreaterThan(0.5);
    expect(plaza.levels.room).toBe(0);
    expect(plaza.muffle).toBe(0);
    expect(plaza.surface).toBe("wet-stone");
    expect(plaza.space).toBe("open");

    // The way in, step by step: each threshold takes more of the city away.
    const path = (["plaza", "terrace", "portal", "reception"] as const).map((zone) => sceneFor("ground", zone));
    for (let i = 1; i < path.length; i += 1) {
      expect(path[i]!.levels.city).toBeLessThan(path[i - 1]!.levels.city);
      expect(path[i]!.muffle).toBeGreaterThan(path[i - 1]!.muffle);
    }
    const lobby = path.at(-1)!;
    expect(lobby.levels.city).toBeLessThanOrEqual(0.12);
    expect(lobby.levels.wind).toBe(0);
    expect(lobby.space).toBe("hall");
    expect(lobby.surface).toBe("stone");
  });

  it("makes a cabin a cabin at every stop", () => {
    for (const place of PLACES) {
      const cabin = sceneFor(place, "lift");
      expect(cabin.space).toBe("cabin");
      expect(cabin.surface).toBe("cabin");
      expect(cabin.levels.hum).toBeGreaterThan(0);
      expect(cabin.levels.city).toBe(0);
    }
  });

  it("gives each floor its own air", () => {
    const media = sceneFor("media", "media");
    const projects = sceneFor("projects", "projects");
    const sketches = sceneFor("sketches", "sketches");
    const office = sceneFor("office", "office");
    // The screening room is the deadest; the workroom drier than the gallery.
    expect(media.space).toBe("cinema");
    expect(media.levels.room).toBeLessThan(sketches.levels.room);
    expect(sketches.levels.room).toBeLessThan(projects.levels.room);
    // Only the floor with a window hears the city, and only its lowest octaves.
    expect(office.levels.city).toBeGreaterThan(0);
    expect(office.muffle).toBe(1);
    for (const floor of [media, projects, sketches, sceneFor("lab", "lab")]) expect(floor.levels.city).toBe(0);
    expect(new Set([media.key, projects.key, sketches.key, office.key]).size).toBe(4);
  });

  it("lets the lab's lines hum only from close by", () => {
    const [line] = floorById("lab").lines;
    expect(line).toBeDefined();
    expect(lineNearness(line!.z)).toBe(1);
    expect(lineNearness(line!.z + 0.9)).toBeCloseTo(0.5, 6);
    expect(lineNearness(line!.z + 3)).toBe(0);
    const far = sceneFor("lab", "lab", 0);
    const near = sceneFor("lab", "lab", 1);
    expect(near.levels.hum).toBe(1);
    expect(far.levels.hum).toBeGreaterThan(0);
    expect(far.levels.hum).toBeLessThan(0.4);
  });
});

describe("a door", () => {
  it("lets the other side in while it stands open, and never more than the other side itself", () => {
    const shut = sceneFor("ground", "reception", 0, 0);
    const half = sceneFor("ground", "reception", 0, 0.5);
    const open = sceneFor("ground", "reception", 0, 1);
    expect(shut).toEqual(sceneFor("ground", "reception"));
    expect(half.levels.city).toBeGreaterThan(shut.levels.city);
    expect(open.levels.city).toBeGreaterThan(half.levels.city);
    expect(open.muffle).toBeLessThan(shut.muffle);
    // Wide open, the lobby is still quieter and duller than the porch outside its doors.
    const porch = sceneFor("ground", "portal", 0, 1);
    expect(open.levels.city).toBeLessThan(porch.levels.city);
    expect(open.muffle).toBeGreaterThan(porch.muffle);
    expect(porch.levels.city).toBeLessThan(sceneFor("ground", "terrace").levels.city);
    // The scene keeps its name: it is the same place, with a door open.
    expect(open.key).toBe(shut.key);

    // A cabin with its doors apart hears the floor over its machine.
    const cabin = sceneFor("lab", "lift", 0, 0);
    const parted = sceneFor("lab", "lift", 0, 1);
    expect(parted.levels.room).toBeGreaterThan(cabin.levels.room);
    expect(parted.levels.hum).toBeLessThan(cabin.levels.hum);
    // Nonsense in, the shut door out.
    expect(sceneFor("ground", "reception", 0, Number.NaN)).toEqual(shut);
    expect(sceneFor("ground", "reception", 0, 7)).toEqual(open);
  });

  it("is heard from the side it is on", () => {
    // Looking along -z (yaw 0), +x is to the right.
    expect(panOf(0, 0, 0, 10, 0)).toBeCloseTo(0.7, 6);
    expect(panOf(0, 0, 0, -10, 0)).toBeCloseTo(-0.7, 6);
    // Straight ahead and straight behind are in the middle.
    expect(panOf(0, 0, 0, 0, -10)).toBeCloseTo(0, 6);
    expect(panOf(0, 0, 0, 0, 10)).toBeCloseTo(0, 6);
    // Turn a quarter to the left (now looking along -x): what was ahead is on the right.
    expect(panOf(0, 0, Math.PI / 2, 0, -10)).toBeGreaterThan(0.6);
    // In the doorway it is all round, and it never sits in one ear only.
    expect(panOf(0, 0, 0, 0.3, 0)).toBe(0);
    for (let angle = 0; angle < 6.3; angle += 0.37) {
      expect(Math.abs(panOf(1, 2, angle, 9, -4))).toBeLessThanOrEqual(0.7);
    }
  });
});

describe("the signal", () => {
  it("has a note for every stop of the lifts, rising from the lobby to the office", () => {
    expect(STOP_NOTES).toHaveLength(PLACES.length);
    for (let i = 1; i < STOP_NOTES.length; i += 1) expect(STOP_NOTES[i]!).toBeGreaterThan(STOP_NOTES[i - 1]!);
    // An octave from bottom to top: the office is the lobby's note again, higher.
    expect(STOP_NOTES.at(-1)! / STOP_NOTES[0]!).toBeCloseTo(2, 3);
  });
});

describe("the engine, where there is no audio", () => {
  it("is silent and harmless: nothing throws, and feet are still counted", () => {
    const engine = new AudioEngine();
    expect(engine.state).toBe("locked");
    engine.unlock();
    expect(engine.state).toBe("locked");
    engine.setScene(sceneFor("ground", "plaza"));
    expect(engine.sceneKey).toBe("ground:plaza");
    engine.step("walk");
    engine.step("run");
    expect(engine.steps).toBe(2);
    engine.door("lift", true);
    engine.startRide(true);
    engine.endRide(true, 3);
    engine.ui("contact");
    engine.arrive();
    engine.duck(true);
    engine.rideProgress(0.5);
    engine.update();
    engine.dispose();
  });

  it("tells whoever listens when the visitor's switch moves", () => {
    const engine = new AudioEngine();
    let calls = 0;
    const stop = engine.subscribe(() => {
      calls += 1;
    });
    engine.setEnabled(false);
    expect(engine.state).toBe("off");
    engine.setEnabled(false);
    expect(calls).toBe(1);
    engine.setEnabled(true);
    expect(engine.state).toBe("locked");
    stop();
    engine.setEnabled(false);
    expect(calls).toBe(2);
  });

  it("keeps every trim a quiet, positive gain", () => {
    const flat = [...Object.values(TRIM.layers), TRIM.car, TRIM.step, TRIM.door, TRIM.signal, TRIM.motor, TRIM.ui, TRIM.arrival];
    for (const value of flat) {
      expect(value).toBeGreaterThan(0);
      expect(value).toBeLessThan(1);
    }
  });
});
