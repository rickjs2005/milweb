import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CASE_LABELS, OFFICE, worksOf, type Work } from "@/data/portfolio";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { floorColliders, overlapsBody } from "@/game/physics/colliders";
import { CHARACTER_CAPSULE } from "@/game/physics/RapierCharacterBody";
import { HQ } from "@/game/world/layout";
import { BAY_IDS, faceVector, floorById, FLOORS, ROOM, SCREEN, type ExhibitSpot, type FloorBay, type FloorId } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";

const floor = floorById("projects");
const works = worksOf("projects");
const { y, screen } = floor;
/** What a visitor's body standing at (x, z) on a floor would be inside of. */
const hitsOn = (id: FloorId, level: number) => {
  const mine = floorColliders().filter((collider) => collider.id.startsWith(`${id}-`));
  return (x: number, z: number) =>
    mine.filter((collider) => overlapsBody(collider, x, level, z, CHARACTER_CAPSULE.radius, CHARACTER_CAPSULE.height)).map((collider) => collider.id);
};
const hits = hitsOn("projects", y);

/** A fin, as the stretch of the plan it stands on. */
const fins = floor.pylons.map((fin) => ({
  id: fin.id,
  x0: fin.x - fin.width / 2,
  x1: fin.x + fin.width / 2,
  z0: fin.z - fin.thickness / 2,
  z1: fin.z + fin.thickness / 2,
  height: fin.height,
}));
const back = fins.filter((fin) => fin.z0 === ROOM.back).sort((a, b) => a.x0 - b.x0);
const front = fins.filter((fin) => fin.z1 === ROOM.front).sort((a, b) => a.x0 - b.x0);
/** The nave: what the fins leave free down the middle of the room. */
const nave = { z0: Math.max(...back.map((fin) => fin.z1)), z1: Math.min(...front.map((fin) => fin.z0)) };

/** The same place on the plan, give or take what a sum of decimals leaves behind. */
const same = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** Where one stands to look at a screen: the same sum as the interactables'. */
const standOf = (spot: ExhibitSpot) => {
  const [nx, nz] = faceVector(spot.face);
  return { x: spot.x + nx * 1.6, z: spot.z + nz * 1.6 };
};

/** The stretch of the plan a bay is: between the fins (or walls) either side of it, from its wall to the nave. */
function boundsOf(bay: FloorBay) {
  const onFront = bay.label.spot.z === ROOM.front;
  const side = onFront ? front : back;
  const walls = [ROOM.west, ...side.flatMap((fin) => [fin.x0, fin.x1]), ROOM.east];
  // The fins cut the wall into stretches: the bay is the one its name is over.
  for (let index = 0; index < walls.length; index += 2) {
    const [x0, x1] = [walls[index]!, walls[index + 1]!];
    if (bay.label.spot.x > x0 && bay.label.spot.x < x1) return { x0, x1, z0: onFront ? nave.z1 : ROOM.back, z1: onFront ? ROOM.front : nave.z0 };
  }
  throw new Error(`the bay "${bay.id}" is over no stretch of wall`);
}

const inBay = (bay: FloorBay): readonly Work[] => bay.works.map((index) => works[index]!);

describe("the gallery of projects", () => {
  it("is a nave from the lifts to the floor's name, with four bays on each side of it", () => {
    expect(back).toHaveLength(3);
    expect(front).toHaveLength(3);
    expect(fins).toHaveLength(6);
    for (const fin of fins) {
      // A fin is long enough for a screen's panel and thin enough to be a wall, not a block.
      expect(fin.z1 - fin.z0).toBeGreaterThan(screen.panelWidth);
      expect(fin.x1 - fin.x0).toBeLessThan(0.7);
      expect(fin.height).toBeGreaterThan(screen.centre + screen.panelHeight / 2);
      expect(fin.height).toBeLessThan(floor.ceiling - 0.6);
    }
    // The two sides mirror each other, and the bays are of one width.
    expect(back.map((fin) => Math.round(fin.x0 * 1000))).toEqual(front.map((fin) => Math.round(fin.x0 * 1000)));
    const edges = [ROOM.west, ...back.flatMap((fin) => [fin.x0, fin.x1]), ROOM.east];
    const widths = [0, 2, 4, 6].map((index) => Math.round((edges[index + 1]! - edges[index]!) * 100));
    expect(new Set(widths).size).toBe(1);
    // Both doorways of the lifts open onto the nave, with room to walk out of them.
    for (const z of HQ.lifts.centersZ) {
      expect(z - HQ.lifts.doorWidth / 2).toBeGreaterThanOrEqual(nave.z0 - 1e-9);
      expect(z + HQ.lifts.doorWidth / 2).toBeLessThanOrEqual(nave.z1 + 1e-9);
    }
    expect(nave.z1 - nave.z0).toBeGreaterThan(6);
    // And the floor's name is written across the end of it, not behind a fin.
    const half = (floor.mural!.text ?? floor.mural!.width) / 2;
    expect(floor.mural!.z - half).toBeGreaterThan(nave.z0);
    expect(floor.mural!.z + half).toBeLessThan(nave.z1);
    // No other floor is cut into bays.
    for (const other of FLOORS) if (other.id !== "projects") expect([other.bays.length, other.pitch], other.id).toEqual([0, null]);
  });

  it("hangs every piece in a bay, in the order one walks them, and the last bay keeps none", () => {
    expect(floor.bays.map((bay) => bay.id)).toEqual([...BAY_IDS]);
    expect(floor.bays.reduce((sum, bay) => sum + bay.pieces, 0)).toBe(works.length);
    expect(floor.exhibits).toHaveLength(works.length);
    expect(works.length).toBeGreaterThanOrEqual(24);
    let next = 0;
    for (const bay of floor.bays) {
      expect(bay.first, bay.id).toBe(next);
      next += bay.pieces;
      const bounds = boundsOf(bay);
      // Its name is over its own wall, midway along the bay.
      expect(bay.label.spot.x).toBeCloseTo((bounds.x0 + bounds.x1) / 2, 6);
      expect(bay.label.centre - bay.label.height / 2).toBeGreaterThan(screen.centre + screen.panelHeight / 2);
      expect(bay.label.centre + bay.label.height / 2).toBeLessThan(floor.ceiling);
      expect(bay.label.width).toBeLessThan(bounds.x1 - bounds.x0);
      // A bay is a wall and what stands either side of it: two, three or four screens.
      if (bay.id !== "quote") expect([3, 4], bay.id).toContain(bay.pieces);
      for (const spot of bay.works.map((index) => floor.exhibits[index]!)) {
        // Whoever looks at it stands in the bay: on its rug, not in the nave and not next door.
        const stand = standOf(spot);
        expect(stand.x, bay.id).toBeGreaterThan(bounds.x0);
        expect(stand.x, bay.id).toBeLessThan(bounds.x1);
        expect(stand.z, bay.id).toBeGreaterThan(bounds.z0);
        expect(stand.z, bay.id).toBeLessThan(bounds.z1);
      }
    }
    expect(floor.bays.at(-1)).toMatchObject({ id: "quote", pieces: 0 });
    // Four bays on each side, and the two by the lifts are the first and the last.
    const sides = floor.bays.map((bay) => bay.label.spot.z);
    expect(sides.filter((z) => z === ROOM.front)).toHaveLength(4);
    expect(sides.filter((z) => z === ROOM.back)).toHaveLength(4);
    const byTheLifts = back.at(-1)!.x1;
    expect(floor.bays[0]!.label.spot.x).toBeGreaterThan(byTheLifts);
    expect(floor.bays.at(-1)!.label.spot.x).toBeGreaterThan(byTheLifts);
  });

  it("sets each screen on a wall, on a fin or on the end wall of its bay, whole, and clear of the next one", () => {
    const half = screen.panelWidth / 2;
    floor.exhibits.forEach((spot, index) => {
      const along = spot.face.endsWith("z") ? spot.x : spot.z;
      if (spot.face.endsWith("z")) {
        // On a long wall: inside its bay, clear of the fins.
        expect([ROOM.back, ROOM.front]).toContain(spot.z);
        expect(spot.x - half).toBeGreaterThanOrEqual(ROOM.west);
        expect(spot.x + half).toBeLessThanOrEqual(ROOM.east);
        for (const fin of fins) expect(spot.x + half < fin.x0 || spot.x - half > fin.x1, `${index} ${fin.id}`).toBe(true);
      } else if (same(spot.x, ROOM.west)) {
        // On the wall at the far end of the room, in one of the two bays there: clear of the
        // nave, where the floor's name is written.
        expect(spot.face).toBe("+x");
        expect(spot.z + half < nave.z0 || spot.z - half > nave.z1, `screen ${index}`).toBe(true);
        expect(spot.z - half).toBeGreaterThanOrEqual(ROOM.back);
        expect(spot.z + half).toBeLessThanOrEqual(ROOM.front);
      } else {
        // On a fin: on one of its two faces, looking away from it, the panel inside its length.
        const fin = fins.find((candidate) => (same(spot.x, candidate.x0) || same(spot.x, candidate.x1)) && spot.z > candidate.z0 && spot.z < candidate.z1);
        expect(fin, `screen ${index} is on no fin`).toBeDefined();
        expect(spot.face).toBe(same(spot.x, fin!.x0) ? "-x" : "+x");
        expect(spot.z - half).toBeGreaterThanOrEqual(fin!.z0);
        expect(spot.z + half).toBeLessThanOrEqual(fin!.z1);
      }
      for (const other of floor.exhibits.slice(index + 1)) {
        if (other.face !== spot.face) continue;
        const onePlane = spot.face.endsWith("z") ? other.z === spot.z : other.x === spot.x;
        if (onePlane) expect(Math.abs((spot.face.endsWith("z") ? other.x : other.z) - along)).toBeGreaterThanOrEqual(screen.panelWidth);
      }
    });
    // Each fin carries a screen on both faces, but for the one that faces the lifts in the last bay.
    for (const fin of fins) {
      const faces = floor.exhibits.filter((spot) => spot.face.endsWith("x") && (same(spot.x, fin.x0) || same(spot.x, fin.x1)) && spot.z > fin.z0 && spot.z < fin.z1);
      expect(faces.length, fin.id).toBe(fin.id === "fin-back-east" ? 1 : 2);
    }
    // Its screens are a size smaller than the building's, so that this many fit.
    expect(screen.width).toBeLessThan(SCREEN.width);
    expect(screen.panelWidth).toBeGreaterThan(screen.width);
  });

  it("offers, to somebody in front of a screen, that screen's piece: also in a bay's corner", () => {
    floor.exhibits.forEach((spot, index) => {
      const [nx, nz] = faceVector(spot.face);
      // From a step away to two and a bit, and a step to either side of the screen's middle.
      for (const out of [1, 1.6, 2.2]) {
        for (const aside of [-0.7, 0, 0.7]) {
          const x = spot.x + nx * out + nz * aside;
          const z = spot.z + nz * out + nx * aside;
          expect(hits(x, z), `in front of ${works[index]!.slug}`).toEqual([]);
          expect(withinReach("projects", x, z)?.slug, `${out} m from ${works[index]!.slug}, ${aside} m aside`).toBe(works[index]!.slug);
        }
      }
    });
  });

  it("can be walked: from either lift to every screen and to the counter, round whatever stands in the room", () => {
    const { panel, plinth } = floor.show!;
    const stage = { x0: floor.blocks.find((block) => block.id === "stage-wall")!.x0, x1: plinth.x1, z0: Math.min(plinth.z0, panel.z - panel.width / 2 - 0.3), z1: Math.max(plinth.z1, panel.z + panel.width / 2 + 0.3) };
    const lines = { front: HQ.lifts.centersZ[0]!, back: HQ.lifts.centersZ[1]! };
    const free = (from: { x: number; z: number }, to: { x: number; z: number }, what: string) => {
      const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.1);
      for (let step = 0; step <= steps; step += 1) {
        const t = steps === 0 ? 0 : step / steps;
        const x = from.x + (to.x - from.x) * t;
        const z = from.z + (to.z - from.z) * t;
        expect(hits(x, z), `${what} at ${x.toFixed(2)}, ${z.toFixed(2)}`).toEqual([]);
      }
    };
    const stands = [
      ...floor.exhibits.map((spot, index) => ({ ...standOf(spot), what: works[index]!.slug })),
      { ...floor.show!.bench.stand, what: "Caio's bench" },
      { ...floor.show!.stand, what: "the stage" },
    ];
    for (const door of HQ.lifts.centersZ) {
      for (const stand of stands) {
        // Out of the cabin; over to the side of the nave the bay is on; along it; into the bay.
        // The stage stands across the nave (22 Dec 2026): what is beyond it is reached by either end of it.
        const line = stand.z > (nave.z0 + nave.z1) / 2 ? lines.front : lines.back;
        const by = stand.z > (nave.z0 + nave.z1) / 2 ? stage.z1 + 0.75 : stage.z0 - 0.75;
        const round = stand.x < stage.x1 + 0.6 ? [{ x: stage.x1 + 1.6, z: line }, { x: stage.x1 + 1.6, z: by }, { x: stage.x0 - 0.75, z: by }, { x: stage.x0 - 0.75, z: line }, { x: Math.min(stage.x0 - 0.75, stand.x), z: line }] : [{ x: stand.x, z: line }];
        const route = [{ x: ROOM.east - 0.5, z: door }, { x: ROOM.east - 1.9, z: door }, { x: ROOM.east - 1.9, z: line }, ...round, { x: stand.x, z: round.at(-1)!.z }, stand];
        for (let leg = 1; leg < route.length; leg += 1) free(route[leg - 1]!, route[leg]!, `to ${stand.what}`);
      }
    }
  });

  it("opens on the highlight Rick chose, facing the lifts, with work made for clients beside it", () => {
    const [highlights, ...rest] = floor.bays;
    expect(highlights!.id).toBe("highlights");
    // The first is on the stage, opposite the lifts: Terral (floors/projects). Its screen among the others is in the archive.
    expect(works[0]!.slug).toBe("terral");
    // On the fin at the left of whoever comes out of the lifts, a mechanism (the brief of 23 Dec 2026, "À esquerda, sugira um objeto mecânico")...
    const facing = floor.exhibits.findIndex((spot) => spot.face === "+x" && same(spot.x, front.at(-1)!.x1));
    expect(works[facing]!.slug).toBe("aurex-timepieces");
    // ... and beyond Sofia, at the right, somewhere to go: Zanzibar.
    const beyond = floor.exhibits.findIndex((spot) => spot.face === "+x" && spot.x > 0 && spot.x < 1 && spot.z < -10);
    expect(works[beyond]!.slug).toBe("mabrouk-zanzibar");
    // The rest of that bay was made for clients, and says so: the two sites of one company, side by side.
    expect(inBay(highlights!).filter((work) => work.client).map((work) => work.slug).sort()).toEqual(["kavita-drones", "kavita-institucional"]);
    // No piece hangs twice in the room, and the last bay holds none.
    for (const work of works) expect(works.filter((other) => other.slug === work.slug)).toHaveLength(1);
    expect(rest.at(-1)!.pieces).toBe(0);
  });

  it("is plain about what each piece is: a client's, a proposal, a demo, a concept — and claims nothing for one it knows little of", () => {
    for (const gallery of ["projects", "sketches", "lab"] as const) {
      for (const work of worksOf(gallery)) {
        if (work.page) {
          // The light site wrote it: what it says the piece is, it says in every language (it
          // says nothing of one or two, and nothing is then said here).
          if (work.status) for (const locale of LOCALES) expect(work.status[locale].length, `${work.slug} ${locale}`).toBeGreaterThanOrEqual(3);
          // A proposal made for a real company carries the caveat that it is not that company's site.
          if (work.status && /proposta comercial/i.test(work.status.pt)) expect(work.note?.pt.length ?? 0, work.slug).toBeGreaterThan(20);
          expect(work.problem && work.result, work.slug).toBeTruthy();
        } else {
          // Written from its repository: no client, no problem solved, no result is claimed.
          expect([work.client, work.problem, work.result, work.metric, work.note], work.slug).toEqual([null, null, null, null, null]);
          for (const locale of LOCALES) expect(work.tagline[locale].trim().length, `${work.slug} ${locale}`).toBeGreaterThan(10);
        }
        // A fan's or an independent concept about somebody else's brand is never a client's.
        if (work.unofficial) expect(work.client, work.slug).toBeNull();
        expect(work.image && existsSync(path.join("public", work.image)), work.slug).toBe(true);
      }
    }
  });

  it("never says a piece is live when its address does not answer", () => {
    for (const gallery of ["projects", "sketches", "lab"] as const) {
      for (const work of worksOf(gallery)) {
        if (work.live || !work.status) continue;
        // "Live soon" is a promise, not a claim; "live" is one.
        expect(work.status.pt, work.slug).not.toMatch(/(^|· )no ar$|[^e] no ar$/);
        expect(work.status.en, work.slug).not.toMatch(/(^|· | )live$/);
        expect(work.status.es, work.slug).not.toMatch(/(^|· )en línea$|[^o] en línea$/);
      }
    }
  });
});

describe("the sketch room", () => {
  const room = floorById("sketches");
  const pieces = worksOf("sketches");
  const blocked = hitsOn("sketches", room.y);

  it("keeps every piece in its notebook of every sketch, and each on a sheet of one of its four benches (the atelier, 20 and 21 Dec 2026)", () => {
    // No screen on its walls any more: the notebook has them all, and each bench its own.
    expect(room.atelier).toBe(true);
    expect(room.exhibits).toHaveLength(0);
    const pinned = interactablesAt("sketches").filter((thing) => thing.kind === "draft");
    expect(pinned).toHaveLength(pieces.length);
    for (const thing of pinned) {
      expect(blocked(thing.position[0], thing.position[2]), thing.id).toEqual([]);
      expect(withinReach("sketches", thing.position[0], thing.position[2])?.id, thing.id).toBe(thing.id);
    }
    expect(pieces.length).toBeGreaterThanOrEqual(10);
    const things = interactablesAt("sketches");
    const index = things.find((thing) => thing.kind === "sketchIndex")!;
    expect(index).toBeDefined();
    expect(blocked(index.position[0], index.position[2])).toEqual([]);
    expect(withinReach("sketches", index.position[0], index.position[2])?.id).toBe(index.id);
    // Império do Café's farm and Pânico de Estado's city are opened from their sketches' notebooks, not by themselves.
    expect(things.some((thing) => thing.kind === "book" || thing.kind === "city")).toBe(false);
    for (const thing of things.filter((each) => each.kind === "macaw" || each.kind === "wave")) {
      expect(blocked(thing.position[0], thing.position[2]), thing.id).toEqual([]);
      expect(withinReach("sketches", thing.position[0], thing.position[2])?.id, thing.id).toBe(thing.id);
    }
    // Every piece here is a site somebody can be shown: none is a photograph standing in for one.
    for (const work of pieces) expect(work.page || work.unofficial || work.live, work.slug).toBeTruthy();
  });

  it("says which of its pieces are a fan's concept about somebody else's brand, and only of those", () => {
    const fans = pieces.filter((work) => work.unofficial).map((work) => work.slug);
    expect(fans).toEqual(expect.arrayContaining(["as-copas", "one-piece", "akatsuki", "spiderman-bnd", "real-madrid-legacy", "vingadores-doutor-destino"]));
    // His own pieces — a game, an atlas, a film — are not somebody else's brand.
    for (const slug of ["panico-de-estado", "imperio-cafe", "atlas-politico"]) expect(fans, slug).not.toContain(slug);
    // The film that runs in a browser is an experiment: it hangs in the Lab.
    expect(pieces.some((work) => work.slug === "vorcaro-film")).toBe(false);
    expect(worksOf("lab").some((work) => work.slug === "vorcaro-film")).toBe(true);
    // No piece hangs on this floor and on the Projects floor at once.
    for (const work of pieces) expect(works.some((other) => other.slug === work.slug), work.slug).toBe(false);
  });
});

describe("what a panel shows of a piece beyond its first screen", () => {
  const all = (["projects", "sketches", "lab"] as const).flatMap((gallery) => worksOf(gallery));

  it("has more screens of most pieces, each a file in the site with what is on it said in three languages", () => {
    let pictures = 0;
    for (const work of all) {
      // Three at most: a panel is a look at the piece, the case on the light site is the rest.
      expect(work.gallery.length, work.slug).toBeLessThanOrEqual(3);
      for (const shot of work.gallery) {
        pictures += 1;
        expect(existsSync(path.join("public", shot.image)), shot.image).toBe(true);
        expect(shot.image).not.toBe(work.image);
        for (const locale of LOCALES) expect(shot.alt[locale].trim().length, `${work.slug} ${locale}`).toBeGreaterThan(8);
      }
      expect(new Set(work.gallery.map((shot) => shot.image)).size).toBe(work.gallery.length);
    }
    expect(pictures).toBeGreaterThan(40);
    // On the floor that sells, most pieces have them.
    expect(works.filter((work) => work.gallery.length > 0).length).toBeGreaterThan(works.length * 0.6);
  });

  it("shows every project, and every piece that is online, as a desktop, a tablet and a phone show it: screenshots, each a file in the site", () => {
    const shown = all.filter((work) => work.devices);
    expect(shown.length).toBeGreaterThanOrEqual(8);
    for (const work of shown) {
      for (const device of ["desktop", "tablet", "phone"] as const) {
        const file = work.devices![device];
        expect(file, `${work.slug} ${device}`).toBe(`/portfolio/devices/${work.slug}-${device}.webp`);
        expect(existsSync(path.join("public", file!)), file!).toBe(true);
      }
    }
    // The highlight is one of them; and every piece with an address to open has them, but the
    // film, which is one fixed stage and not a page that fits a screen.
    expect(works[0]!.devices).not.toBeNull();
    for (const work of all) if (work.live && work.slug !== "vorcaro-film") expect(work.devices, work.slug).not.toBeNull();
    // Every project of the Projects floor is shown on the three screens, online or not (Rick, 15
    // Dec 2026: "todos os projetos têm que mostrar no mobile, tablet e desktop"). One whose site
    // is down was photographed from its repository, run here (tools/content/devices.mts --from).
    for (const work of works) for (const device of ["desktop", "tablet", "phone"] as const) expect(work.devices?.[device], `${work.slug} ${device}`).toBeTruthy();
    for (const locale of LOCALES) {
      const words = DICTIONARIES[locale].exhibit.devices;
      expect(new Set([words.desktop, words.tablet, words.phone]).size).toBe(3);
      expect(words.title.trim().length).toBeGreaterThan(5);
    }
  });

  it("sums the making of a piece up in a few lines, in the light site's words", () => {
    for (const work of all) {
      expect(work.highlights.length, work.slug).toBeLessThanOrEqual(6);
      for (const item of work.highlights) {
        for (const locale of LOCALES) {
          expect(item.label[locale].trim().length, `${work.slug} ${locale}`).toBeGreaterThan(3);
          expect(item.detail[locale].trim().length, `${work.slug} ${locale}`).toBeGreaterThan(15);
        }
      }
    }
    expect(works.filter((work) => work.highlights.length > 0).length).toBeGreaterThan(works.length * 0.7);
    for (const locale of LOCALES) {
      expect(CASE_LABELS.built[locale].trim().length).toBeGreaterThan(5);
      expect(CASE_LABELS.more[locale].trim().length).toBeGreaterThan(5);
    }
  });

  it("lists, where somebody decides, the guarantees the light site lists there: none is a price or a testimonial", () => {
    expect(OFFICE.trust.length).toBeGreaterThanOrEqual(3);
    expect(OFFICE.trust.length % 2).toBe(0);
    for (const seal of OFFICE.trust) {
      for (const locale of LOCALES) {
        expect(seal[locale].trim().length, locale).toBeGreaterThan(5);
        // Short enough for half the width of the fin it is written on.
        expect(seal[locale].length, seal[locale]).toBeLessThan(26);
        expect(seal[locale]).not.toMatch(/[$€0-9]/);
      }
    }
    for (const locale of LOCALES) {
      expect(OFFICE.call.sub[locale].trim().length).toBeGreaterThan(30);
      expect(OFFICE.about.title[locale].trim().length).toBeGreaterThan(5);
      expect(OFFICE.about.body[locale].trim().length).toBeGreaterThan(60);
    }
    // Who is hired is a freelancer, and the light site says so.
    expect(OFFICE.about.body.pt).toMatch(/freelancer/i);
  });
});

describe("the bay where a quote is asked for", () => {
  const pitch = floor.pitch!;
  const bay = floor.bays.at(-1)!;
  const bounds = boundsOf(bay);
  const counter = floor.blocks.find((block) => block.id === "quote-desk")!;

  it("keeps the light site's headline and offer for whoever asks: on that fin the exhibition has its archive's board", () => {
    const fin = fins.find((candidate) => candidate.id === "fin-back-east")!;
    expect(pitch.statement.spot.face).toBe("+x");
    expect(pitch.statement.spot.x).toBeCloseTo(fin.x1, 6);
    expect(pitch.statement.spot.z).toBeCloseTo((fin.z0 + fin.z1) / 2, 6);
    expect(pitch.statement.width).toBeLessThan(fin.z1 - fin.z0);
    expect(pitch.statement.centre + pitch.statement.height / 2).toBeLessThan(fin.height);
    expect(pitch.statement.centre - pitch.statement.height / 2).toBeGreaterThan(0.3);
    const { board } = floor.show!;
    expect([board.x, board.z]).toEqual([pitch.statement.spot.x, pitch.statement.spot.z]);
    // What is written there is the light site's, in the three languages.
    for (const locale of LOCALES) expect(OFFICE.headline?.[locale].length ?? 0).toBeGreaterThan(10);
  });

  it("says on the wall what is delivered, and has a counter to ask at, with room to stand", () => {
    expect(pitch.delivers.spot.z).toBe(ROOM.back);
    expect(pitch.delivers.spot.face).toBe("+z");
    expect(pitch.delivers.spot.x - pitch.delivers.width / 2).toBeGreaterThan(bounds.x0);
    expect(pitch.delivers.spot.x + pitch.delivers.width / 2).toBeLessThan(bounds.x1);
    expect(pitch.delivers.centre + pitch.delivers.height / 2).toBeLessThan(floor.ceiling);
    // Two or three to a row, every row full.
    expect(OFFICE.deliverables.length).toBeGreaterThanOrEqual(4);
    expect(OFFICE.deliverables.length % 6).toBe(0);

    // The counter stands in the bay, between whoever asks and the wall they read.
    expect(counter.x0).toBeGreaterThan(bounds.x0);
    expect(counter.x1).toBeLessThan(bounds.x1);
    expect(counter.z0).toBeGreaterThan(ROOM.back + 1.5);
    expect(counter.z1).toBeLessThan(pitch.stand.z - CHARACTER_CAPSULE.radius);
    expect(pitch.stand.z - counter.z1).toBeLessThan(1.3);
    expect(pitch.stand.x).toBeGreaterThan(counter.x0);
    expect(pitch.stand.x).toBeLessThan(counter.x1);
    expect(pitch.stand.z).toBeLessThan(bounds.z1);
    expect(hits(pitch.stand.x, pitch.stand.z)).toEqual([]);
  });

  it("is asked for from the interface and from Sofia: the counter is Caio's bench now, and offers only that", () => {
    const asked = interactablesAt("projects").filter((item) => item.kind === "quote");
    expect(asked).toHaveLength(1);
    expect(asked[0]!.position).toEqual([pitch.stand.x, y, pitch.stand.z]);
    expect(asked[0]!.radius).toBe(pitch.reach);
    expect(pitch.reach).toBe(0);
    expect(withinReach("projects", pitch.stand.x, pitch.stand.z)?.kind).toBe("inspect");
    // Out of the lifts one is offered the lift, not the counter; in the nave, not the counter
    // either (since 15 Dec 2026 Sofia, the floor's guide, stands there: one talks to her).
    for (const z of HQ.lifts.centersZ) expect(withinReach("projects", ROOM.east - 1.2, z)?.kind ?? null).not.toBe("quote");
    expect(withinReach("projects", pitch.stand.x, (nave.z0 + nave.z1) / 2)?.kind ?? null).not.toBe("quote");
    for (const other of ["media", "sketches", "lab", "office", "ground"] as const) {
      expect(interactablesAt(other).some((item) => item.kind === "quote")).toBe(false);
    }
  });
});

describe("the words of the gallery", () => {
  it("names each bay, and the way from a piece to a project of one's own, in three languages", () => {
    for (const locale of LOCALES) {
      const { walls, exhibit, quote, interact } = DICTIONARIES[locale];
      const names = BAY_IDS.map((id) => walls.bays[id]);
      expect(new Set(names).size).toBe(BAY_IDS.length);
      for (const name of names) expect(name.trim().length, locale).toBeGreaterThan(3);
      expect(interact.prompts.quote.trim().length).toBeGreaterThan(5);
      for (const text of [exhibit.quote, quote.title, quote.process, quote.office]) expect(text.trim().length, locale).toBeGreaterThan(8);
      // The message names the piece, and whoever writes if they said who they are.
      const named = exhibit.message("Ana", "Kavita Drones");
      expect(named).toContain("Kavita Drones");
      expect(named).toContain("Ana");
      expect(named).toContain("MilWeb");
      expect(exhibit.message("", "TERRAL")).not.toMatch(/undefined|\s{2,}/);
    }
  });
});
