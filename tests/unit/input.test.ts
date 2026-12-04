import { describe, expect, it } from "vitest";
import { InputState, isGameKey, STICK_RUN_THRESHOLD } from "@/game/input/InputState";

describe("InputState — keyboard", () => {
  it("maps WASD and the arrow keys to the same movement", () => {
    for (const [forward, back, left, right] of [
      ["KeyW", "KeyS", "KeyA", "KeyD"],
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"],
    ] as const) {
      const input = new InputState();
      input.keyDown(forward);
      expect(input.movement()).toEqual({ x: 0, y: 1, run: false });
      input.keyUp(forward);
      input.keyDown(back);
      input.keyDown(right);
      const diagonal = input.movement();
      expect(diagonal.x).toBeCloseTo(Math.SQRT1_2, 6);
      expect(diagonal.y).toBeCloseTo(-Math.SQRT1_2, 6);
      input.keyUp(back);
      input.keyUp(right);
      input.keyDown(left);
      expect(input.movement().x).toBe(-1);
    }
  });

  it("never lets a diagonal be faster than a straight line", () => {
    const input = new InputState();
    input.keyDown("KeyW");
    input.keyDown("KeyD");
    const { x, y } = input.movement();
    expect(Math.hypot(x, y)).toBeCloseTo(1, 6);
  });

  it("cancels opposite keys and runs with either shift", () => {
    const input = new InputState();
    input.keyDown("KeyA");
    input.keyDown("KeyD");
    expect(input.movement()).toEqual({ x: 0, y: 0, run: false });
    input.keyDown("ShiftRight");
    expect(input.movement().run).toBe(true);
    input.keyUp("ShiftRight");
    input.keyDown("ShiftLeft");
    expect(input.movement().run).toBe(true);
  });

  it("reports interact once per press, ignoring key repeat", () => {
    const input = new InputState();
    input.keyDown("KeyE");
    input.keyDown("KeyE", true);
    input.keyDown("KeyE", true);
    expect(input.takeInteract()).toBe(true);
    expect(input.takeInteract()).toBe(false);
    input.keyUp("KeyE");
    input.keyDown("KeyE");
    expect(input.takeInteract()).toBe(true);
  });

  it("tells game keys from the rest, so only those have their default prevented", () => {
    const input = new InputState();
    expect(input.keyDown("KeyW")).toBe(true);
    expect(input.keyDown("KeyQ")).toBe(false);
    expect(input.keyDown("Tab")).toBe(false);
    expect(isGameKey("ArrowDown")).toBe(true);
    expect(isGameKey("F5")).toBe(false);
  });

  it("drops every held key when focus is lost, so nobody keeps walking", () => {
    const input = new InputState();
    input.keyDown("KeyW");
    input.keyDown("ShiftLeft");
    input.setStick(1, 0);
    input.addLook(40, 10);
    input.releaseAll();
    expect(input.movement()).toEqual({ x: 0, y: 0, run: false });
    expect(input.takeLook()).toEqual({ x: 0, y: 0 });
  });
});

describe("InputState — stick, look and zoom", () => {
  it("ignores a stick resting in its dead zone", () => {
    const input = new InputState();
    input.setStick(0.05, 0.08);
    expect(input.movement()).toEqual({ x: 0, y: 0, run: false });
  });

  it("walks on a gentle tilt and runs near the edge", () => {
    const input = new InputState();
    input.setStick(0, 0.5);
    const gentle = input.movement();
    expect(gentle.y).toBeGreaterThan(0.3);
    expect(gentle.y).toBeLessThan(0.6);
    expect(gentle.run).toBe(false);

    input.setStick(0, STICK_RUN_THRESHOLD + 0.05);
    expect(input.movement().run).toBe(true);
  });

  it("keeps the stick's direction and caps its length at 1", () => {
    const input = new InputState();
    input.setStick(1, 1);
    const { x, y } = input.movement();
    expect(Math.hypot(x, y)).toBeCloseTo(1, 6);
    expect(x).toBeCloseTo(y, 6);
  });

  it("lets the keyboard win over the stick", () => {
    const input = new InputState();
    input.setStick(1, 0);
    input.keyDown("KeyW");
    expect(input.movement()).toEqual({ x: 0, y: 1, run: false });
  });

  it("accumulates look and zoom between frames and hands each out once", () => {
    const input = new InputState();
    input.addLook(3, -2);
    input.addLook(4, 5);
    input.addZoom(1);
    input.addZoom(0.5);
    expect(input.takeLook()).toEqual({ x: 7, y: 3 });
    expect(input.takeLook()).toEqual({ x: 0, y: 0 });
    expect(input.takeZoom()).toBe(1.5);
    expect(input.takeZoom()).toBe(0);
  });
});
