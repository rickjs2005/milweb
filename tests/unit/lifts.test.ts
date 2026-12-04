import { Group, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { HQ } from "@/game/world/layout";
import { LiftDoors } from "@/game/world/lifts/LiftDoors";
import { cabinSpot, CABINS, doorSpot, floorLevel } from "@/game/world/places";
import { PlaceStage } from "@/game/world/PlaceStage";

/** Runs the doors for a while, a sixtieth of a second at a time. */
function run(doors: LiftDoors, seconds: number, body: Vector3 | null) {
  for (let t = 0; t < seconds; t += 1 / 60) doors.update(1 / 60, body);
}

const at = (spot: readonly [number, number, number], dx = 0) => new Vector3(spot[0] + dx, spot[1], spot[2]);

describe("the doors of the lifts", () => {
  it("are shut when nobody is near, and one pair per cabin", () => {
    const doors = new LiftDoors();
    expect(doors.root.children).toHaveLength(CABINS * 2);
    run(doors, 2, null);
    expect(doors.shut).toBe(true);
    // Shut, the two leaves of a door meet on its centre line.
    const [a, b] = doors.root.children;
    expect((a!.position.z + b!.position.z) / 2).toBeCloseTo(HQ.lifts.centersZ[0]!, 6);
    expect(Math.abs(b!.position.z - a!.position.z)).toBeCloseTo(HQ.lifts.doorWidth / 2, 6);
    doors.dispose();
  });

  it("part for whoever comes to a doorway, and only that one", () => {
    const doors = new LiftDoors();
    run(doors, 2, at(doorSpot("ground", 0), -1.5));
    expect(doors.opennessOf(0)).toBe(1);
    expect(doors.opennessOf(1)).toBe(0);
    // Fully apart, the doorway is clear from jamb to jamb.
    const [a, b] = doors.root.children;
    expect(b!.position.z - a!.position.z).toBeGreaterThanOrEqual(HQ.lifts.doorWidth * 1.5 - 1e-6);
    // And meet again behind whoever walks away.
    run(doors, 2, at(doorSpot("ground", 0), -8));
    expect(doors.shut).toBe(true);
    doors.dispose();
  });

  it("stay open for somebody standing in the cabin, however deep", () => {
    const doors = new LiftDoors();
    run(doors, 2, at(cabinSpot("ground", 1), 0.9));
    expect(doors.opennessOf(1)).toBe(1);
    doors.dispose();
  });

  it("shut while the lift is moving, whoever is inside, and open again after", () => {
    const doors = new LiftDoors();
    const rider = at(cabinSpot("ground", 0));
    run(doors, 2, rider);
    expect(doors.shut).toBe(false);
    doors.lock(true);
    run(doors, 2, rider);
    expect(doors.shut).toBe(true);
    doors.lock(false);
    run(doors, 2, rider);
    expect(doors.opennessOf(0)).toBe(1);
    doors.dispose();
  });

  it("stand at the stop the visitor is at, and ignore a body on another storey", () => {
    const doors = new LiftDoors();
    doors.moveTo("lab");
    expect(doors.floor).toBe(floorLevel("lab"));
    for (const leaf of doors.root.children) expect(leaf.position.y).toBe(floorLevel("lab"));
    // Somebody in the lobby's cabin is sixty metres below these doors.
    run(doors, 2, at(cabinSpot("ground", 0)));
    expect(doors.shut).toBe(true);
    run(doors, 2, at(cabinSpot("lab", 0)));
    expect(doors.opennessOf(0)).toBe(1);
    doors.dispose();
  });
});

describe("what can be seen from where", () => {
  it("shows the ground and the sky on the ground, the sky alone from a window, neither elsewhere", () => {
    const stage = new PlaceStage();
    const ground = new Group();
    const sky = new Group();
    stage.attachGround(ground);
    stage.attachSky(sky);
    expect([ground.visible, sky.visible]).toEqual([true, true]);

    stage.show("projects");
    expect([ground.visible, sky.visible]).toEqual([false, false]);
    stage.show("office");
    expect([ground.visible, sky.visible]).toEqual([false, true]);
    stage.show("ground");
    expect([ground.visible, sky.visible]).toEqual([true, true]);
  });

  it("applies what it knows to a group that arrives late", () => {
    const stage = new PlaceStage();
    stage.show("media");
    const ground = new Group();
    stage.attachGround(ground);
    expect(ground.visible).toBe(false);
    // A group that went away is simply forgotten.
    stage.attachGround(null);
    stage.show("ground");
    expect(ground.visible).toBe(false);
  });
});
