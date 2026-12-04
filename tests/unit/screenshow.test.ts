import { Mesh, MeshBasicMaterial, PlaneGeometry, Texture } from "three";
import { describe, expect, it } from "vitest";
import { ScreenShow, SHOW } from "@/game/world/floors/ScreenShow";

const LEVEL = 0.9;
const frame = 1 / 60;

/** A screen as a floor makes it: a plane with the piece's first picture on it. */
function screen() {
  const own = new Texture();
  const mesh = new Mesh(new PlaneGeometry(2.88, 1.8), new MeshBasicMaterial({ map: own }));
  mesh.material.color.setScalar(LEVEL);
  return { own, mesh };
}

/** A loader that answers from memory, and remembers what it was asked for and what was let go. */
function library(failing: readonly string[] = []) {
  const asked: string[] = [];
  const made = new Map<string, Texture>();
  const gone: string[] = [];
  const load = (url: string) => {
    asked.push(url);
    if (failing.includes(url)) return Promise.reject(new Error(`no ${url}`));
    const picture = new Texture();
    picture.name = url;
    picture.addEventListener("dispose", () => gone.push(url));
    made.set(`${url}#${asked.length}`, picture);
    return Promise.resolve(picture);
  };
  return { asked, gone, load };
}

/** Lets what was fetched arrive. */
const arrive = async () => {
  for (let turn = 0; turn < 8; turn += 1) await Promise.resolve();
};

/** Runs the show for `seconds` with somebody at `slug` (or nobody), letting pictures arrive as it goes. */
async function run(show: ScreenShow, slug: string | null, seconds: number) {
  for (let elapsed = 0; elapsed < seconds; elapsed += frame) {
    show.update(frame, slug);
    await arrive();
  }
}

/** Runs the show for `seconds` with somebody at `slug` who has picked `chosen`. */
async function run2(show: ScreenShow, slug: string | null, chosen: number | null, seconds: number) {
  for (let elapsed = 0; elapsed < seconds; elapsed += frame) {
    show.update(frame, slug, chosen);
    await arrive();
  }
}

const shown = (mesh: Mesh<PlaneGeometry, MeshBasicMaterial>) => mesh.material.map?.name ?? "";
const bright = (mesh: Mesh<PlaneGeometry, MeshBasicMaterial>) => mesh.material.color.r;

describe("a screen somebody stops at", () => {
  it("stays as it is for whoever only walks past: nothing is fetched", async () => {
    const { load, asked } = library();
    const show = new ScreenShow(load);
    const a = screen();
    show.add("a", a.mesh, a.own, ["a-2", "a-3"], LEVEL);
    await run(show, "a", SHOW.dwell - 0.1);
    await run(show, null, 1);
    expect(asked).toEqual([]);
    expect(a.mesh.material.map).toBe(a.own);
    expect(bright(a.mesh)).toBeCloseTo(LEVEL, 6);
  });

  it("goes through the piece's other screens, one at a time, and round to its own again", async () => {
    const { load, asked } = library();
    const show = new ScreenShow(load);
    const a = screen();
    show.add("a", a.mesh, a.own, ["a-2", "a-3", "a-4"], LEVEL);

    // Still its own picture just before the first change is due.
    await run(show, "a", SHOW.first - 0.1);
    expect(asked).toEqual(["a-2", "a-3", "a-4"]);
    expect(a.mesh.material.map).toBe(a.own);
    expect(show.showing).toEqual({ slug: "a", frame: 0 });

    // The change is a dip: the picture swaps at the bottom of it, and the screen comes back up.
    await run(show, "a", 0.1 + SHOW.fade / 2);
    expect(bright(a.mesh)).toBeLessThan(LEVEL * 0.8);
    expect(a.mesh.material.map).toBe(a.own);
    await run(show, "a", SHOW.fade);
    expect(shown(a.mesh)).toBe("a-2");
    await run(show, "a", SHOW.fade);
    expect(bright(a.mesh)).toBeCloseTo(LEVEL, 6);
    expect(show.showing.frame).toBe(1);

    const seen = ["a-2"];
    for (let change = 0; change < 3; change += 1) {
      await run(show, "a", SHOW.hold);
      seen.push(shown(a.mesh) || "own");
      expect(bright(a.mesh)).toBeGreaterThan(SHOW.dim * LEVEL - 1e-6);
    }
    expect(seen).toEqual(["a-2", "a-3", "a-4", "own"]);
    expect(a.mesh.material.map).toBe(a.own);
    // Nothing was fetched twice for one visit.
    expect(asked).toHaveLength(3);
    // It never goes darker than the dip, nor brighter than the screen is.
    await run(show, "a", SHOW.hold * 2);
    expect(bright(a.mesh)).toBeLessThanOrEqual(LEVEL + 1e-6);
  });

  it("goes back to its own picture when they walk on, and lets the others go", async () => {
    const { load, gone } = library();
    const show = new ScreenShow(load);
    const a = screen();
    show.add("a", a.mesh, a.own, ["a-2", "a-3"], LEVEL);
    await run(show, "a", SHOW.first + 2 * SHOW.fade + 0.2);
    expect(shown(a.mesh)).toBe("a-2");

    await run(show, null, SHOW.fade / 2);
    // Not let go while it is still on the screen.
    expect(gone).toEqual([]);
    await run(show, null, 2 * SHOW.fade);
    expect(a.mesh.material.map).toBe(a.own);
    expect(bright(a.mesh)).toBeCloseTo(LEVEL, 6);
    expect(gone.sort()).toEqual(["a-2", "a-3"]);
    expect(show.showing).toEqual({ slug: null, frame: 0 });
    // The wall's own picture is the wall's: it was never let go.
    let own = true;
    a.own.addEventListener("dispose", () => {
      own = false;
    });
    show.dispose();
    expect(own).toBe(true);
  });

  it("drops a picture that arrives after they have left, and never shows it", async () => {
    const asked: string[] = [];
    const gone: string[] = [];
    let deliver: ((picture: Texture) => void) | null = null;
    const show = new ScreenShow((url) => {
      asked.push(url);
      return new Promise<Texture>((resolve) => {
        deliver = resolve;
      });
    });
    const a = screen();
    show.add("a", a.mesh, a.own, ["a-2"], LEVEL);
    await run(show, "a", SHOW.dwell + 0.1);
    expect(asked).toEqual(["a-2"]);
    await run(show, null, 0.2);
    const late = new Texture();
    late.addEventListener("dispose", () => gone.push("a-2"));
    deliver!(late);
    await run(show, null, 1);
    expect(gone).toEqual(["a-2"]);
    expect(a.mesh.material.map).toBe(a.own);
  });

  it("moves with them from one screen to the next: only the one they stand at holds more than its own", async () => {
    const { load, gone, asked } = library();
    const show = new ScreenShow(load);
    const a = screen();
    const b = screen();
    show.add("a", a.mesh, a.own, ["a-2"], LEVEL);
    show.add("b", b.mesh, b.own, ["b-2"], LEVEL);
    await run(show, "a", SHOW.first + 2 * SHOW.fade + 0.1);
    expect(shown(a.mesh)).toBe("a-2");

    await run(show, "b", SHOW.first + 2 * SHOW.fade + 0.1);
    expect(a.mesh.material.map).toBe(a.own);
    expect(shown(b.mesh)).toBe("b-2");
    expect(gone).toEqual(["a-2"]);
    expect(asked).toEqual(["a-2", "b-2"]);
    expect(show.showing).toEqual({ slug: "b", frame: 1 });
  });

  it("passes over a picture that did not come", async () => {
    const { load } = library(["a-2"]);
    const show = new ScreenShow(load);
    const a = screen();
    show.add("a", a.mesh, a.own, ["a-2", "a-3"], LEVEL);
    await run(show, "a", SHOW.first + 2 * SHOW.fade + 0.1);
    expect(shown(a.mesh)).toBe("a-3");
    await run(show, "a", SHOW.hold + 2 * SHOW.fade);
    expect(a.mesh.material.map).toBe(a.own);
  });

  it("shows the picture somebody picks, at once and for as long as they want it, and goes round again when they let it", async () => {
    const { load, asked } = library();
    const show = new ScreenShow(load);
    const a = screen();
    show.add("a", a.mesh, a.own, ["a-2", "a-3", "a-4"], LEVEL);

    // Picked straight away: nothing is waited for, the others are asked for at once.
    show.update(frame, "a", 2);
    await arrive();
    expect(asked).toEqual(["a-2", "a-3", "a-4"]);
    await run2(show, "a", 2, 2 * SHOW.fade + 0.1);
    expect(shown(a.mesh)).toBe("a-3");
    expect(show.showing).toEqual({ slug: "a", frame: 2 });
    // And it stays there, long past when the screen would have moved on by itself.
    await run2(show, "a", 2, SHOW.hold * 2);
    expect(shown(a.mesh)).toBe("a-3");
    // Another pick; then the screen's own picture.
    await run2(show, "a", 3, 2 * SHOW.fade + 0.1);
    expect(shown(a.mesh)).toBe("a-4");
    await run2(show, "a", 0, 2 * SHOW.fade + 0.1);
    expect(a.mesh.material.map).toBe(a.own);
    // A pick past the last is the last.
    await run2(show, "a", 9, 2 * SHOW.fade + 0.1);
    expect(shown(a.mesh)).toBe("a-4");
    // Let go of, the screen goes round by itself again from where it is.
    await run2(show, "a", null, SHOW.hold + 2 * SHOW.fade);
    expect(a.mesh.material.map).toBe(a.own);
    expect(asked).toHaveLength(3);
  });

  it("leaves alone a screen with nothing more to show, one with no picture, and every screen for a visitor who asked for less motion", async () => {
    const { load, asked } = library();
    const show = new ScreenShow(load);
    const bare = screen();
    const dark = screen();
    show.add("bare", bare.mesh, bare.own, [], LEVEL);
    show.add("dark", dark.mesh, null, ["dark-2"], LEVEL);
    await run(show, "bare", SHOW.first + 1);
    await run(show, "dark", SHOW.first + 1);
    await run(show, "nobody's", SHOW.first + 1);
    expect(asked).toEqual([]);
    expect(show.showing.slug).toBeNull();

    const calm = new ScreenShow(load, true);
    const a = screen();
    calm.add("a", a.mesh, a.own, ["a-2"], LEVEL);
    await run(calm, "a", SHOW.first + SHOW.hold);
    expect(asked).toEqual([]);
    expect(a.mesh.material.map).toBe(a.own);
    expect(bright(a.mesh)).toBeCloseTo(LEVEL, 6);
  });
});
