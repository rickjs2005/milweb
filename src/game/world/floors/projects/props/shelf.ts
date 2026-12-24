import { CylinderGeometry, Group, Mesh, PlaneGeometry, type Texture } from "three";
import { box, disc, ease, glow, letGo, picture, shapeOf, solid, stuff, type PropContext, type StageProp } from "./kit";

/** Prints on the light table (Legends), the pages of a shop on their stands (Samira, RJjstore): the work's own pictures, standing or lying on the plinth. */
function sheet(map: Texture | null, width: number, height: number): Mesh {
  const mesh = new Mesh(new PlaneGeometry(width, height), picture(map, false));
  // The picture fills its print from the top, in its own proportions.
  if (map) {
    const uv = mesh.geometry.getAttribute("uv");
    const wider = shapeOf(map) / (width / height);
    for (let index = 0; index < uv.count; index += 1) uv.setXY(index, (uv.getX(index) - 0.5) * Math.min(1, 1 / wider) + 0.5, 1 - (1 - uv.getY(index)) * Math.min(1, wider));
  }
  return mesh;
}

export function prints({ work, load, calm }: PropContext): StageProp {
  const root = new Group();
  const lit = work.prop === "prints";
  root.add(solid(stuff("#1b1b1c", 0.5), box(4.6, 0.08, 1.0, 0, 0.04, 0.58)));
  if (lit) root.add(solid(glow("#fff4e2", 0.92), box(4.4, 0.012, 0.84, 0, 0.086, 0.58)));
  const count = work.steps.length;
  const cards = work.steps.map((step, index) => {
    const holder = new Group();
    const wide = count === 2 ? 1.5 : 1.16;
    const frame = solid(stuff(lit ? "#f6f2ea" : "#0f0f10", 0.6), box(wide + 0.07, wide * 0.6 + 0.07, 0.014, 0, 0, -0.01));
    holder.add(frame);
    if (step.image) void load(step.image).then((map) => {
      const print = sheet(map, wide, wide * 0.6);
      print.position.z = 0.003;
      holder.add(print);
    });
    holder.position.set((index - (count - 1) / 2) * (wide + 0.24), 0.2, 0.62);
    root.add(holder);
    return holder;
  });
  // What the shop has beside its page: fabric on a rail, never a product that is not in it.
  if (work.prop === "tone" || work.prop === "shelf") {
    const tones = work.prop === "tone" ? ["#d9c9a8", "#f4f2ee"] : ["#7c2f3e", "#e9d8c4", "#2b2a2d"];
    tones.forEach((tone, index) => {
      const roll = solid(stuff(tone, 0.95), ...[0, 1, 2].map((fold) => box(0.5 - fold * 0.02, 0.045, 0.36, 0, 0.1 + fold * 0.05, 0)));
      roll.position.set((index % 2 ? 1 : -1) * (2.1 - Math.floor(index / 2) * 0.1), Math.floor(index / 2) * 0.15, 0.62);
      root.add(roll);
    });
  }
  return {
    root,
    update(delta, { step, progress, open, sim }) {
      // The page as a phone shows it is taller than the panel is free: the prints lie down for it.
      const down = lit && sim.moved && open;
      // Two states face to face: the nearer the line is to one, the more it stands up.
      const chosen = work.control === "pair" && open ? (progress > 0.5 ? 1 : 0) : step;
      cards.forEach((card, index) => {
        const on = index === chosen && open;
        card.rotation.x = ease(card.rotation.x, down ? -1.42 : on ? -0.28 : lit ? -0.86 : -0.62, delta, 6, calm);
        card.position.y = ease(card.position.y, down ? 0.12 : on ? 0.47 : lit ? 0.3 : 0.32, delta, 6, calm);
        card.position.z = ease(card.position.z, on ? 0.72 : 0.6, delta, 6, calm);
      });
    },
    dispose: () => letGo(root),
  };
}

/** The simulations' things on the plinth: what is moved on the board is moved here too. */
export function pieces({ work, calm }: PropContext): StageProp {
  const root = new Group();
  const wood = stuff("#3a2f27", 0.8);
  root.add(solid(stuff("#1b1b1c", 0.5), box(4.6, 0.06, 1.0, 0, 0.03, 0.58)));
  const paper = stuff("#b9b3a5", 0.85);
  const accent = stuff("#ff4f00", 0.5, 0, { emissive: "#ff4f00", glow: 0.35 });
  let move: (delta: number, state: { moved: boolean; view: number; count: number }, time: number) => void = () => undefined;
  if (work.prop === "cards") {
    // Two trays, and the one card that goes from the first to the second.
    root.add(...[-0.8, 0.8].map((x) => solid(wood, box(1.4, 0.03, 0.84, x, 0.075, 0.58), box(1.4, 0.07, 0.02, x, 0.1, 0.17))));
    root.add(...[-1.1, -0.72, 0.5].map((x, i) => solid(stuff("#8f8a80", 0.85), box(0.3, 0.02, 0.4, x, 0.1, 0.42 + i * 0.05))));
    const card = solid(paper, box(0.46, 0.022, 0.3));
    card.add(solid(accent, box(0.46, 0.024, 0.04, 0, 0, -0.13)));
    root.add(card);
    let at = 0;
    move = (delta, { moved }) => {
      at = ease(at, moved ? 1 : 0, delta, 4, calm);
      card.position.set(-0.62 + at * 1.5, 0.11 + Math.sin(Math.PI * at) * 0.42, 0.78);
      card.rotation.set(0.12 + Math.sin(Math.PI * at) * 0.3, 0, -Math.sin(Math.PI * at) * 0.24);
    };
  } else if (work.prop === "parcel") {
    // Order A01's box, from the counter to the warehouse to the road.
    const crate = solid(stuff("#b98a58", 0.85), box(0.5, 0.34, 0.4, 0, 0.17, 0));
    crate.add(solid(paper, box(0.24, 0.13, 0.006, 0, 0.2, 0.204)), solid(accent, box(0.502, 0.03, 0.402, 0, 0.17, 0)));
    const lamps = [-1.6, 0, 1.6].map((x) => {
      const lamp = solid(glow("#ff4f00", 1.3), disc(0.05, 0.01, 0, 0, 0, 24).rotateX(-Math.PI / 2));
      lamp.position.set(x, 0.072, 0.96);
      root.add(solid(wood, box(1.2, 0.05, 0.76, x, 0.075, 0.5)), lamp);
      return lamp;
    });
    root.add(crate);
    move = (delta, { view }) => {
      crate.position.set(ease(crate.position.x, (view - 1) * 1.6, delta, 4, calm), 0.1, 0.5);
      crate.rotation.y = -0.24;
      lamps.forEach((lamp, index) => { lamp.visible = index === view; });
    };
  } else if (work.prop === "feed") {
    // A sheet of paper with words, on either side of a pane: only what is published crosses it.
    const note = solid(paper, box(0.7, 0.5, 0.012, 0, 0.25, 0));
    note.scale.setScalar(0.72);
    note.add(solid(stuff("#26262b", 0.8), ...[0.38, 0.29, 0.2].map((y, i) => box(0.5 - i * 0.12, 0.03, 0.002, -0.04 - i * 0.06, y, 0.0075))));
    root.add(note, solid(stuff("#9fb6c4", 0.1, 0.2, { opacity: 0.24 }), box(0.03, 0.9, 0.9, 0, 0.5, 0.58)));
    // In review, a copy of it is on the reviewer's stand: the same words, another pair of eyes.
    const copy = note.clone();
    copy.position.set(1.9, 0.08, 0.5);
    copy.rotation.set(-0.24, -0.5, 0);
    root.add(copy);
    move = (delta, { moved, view }) => {
      note.position.set(ease(note.position.x, moved ? 1.0 : -1.1, delta, 3.4, calm), 0.08, 0.62);
      note.rotation.x = -0.24;
      copy.visible = view === 2;
    };
  } else if (work.prop === "order") {
    // Three things on the shelf; as many of the chosen one as are asked for.
    const cheese = stuff("#ecd9a0", 0.7);
    const goods = [
      Array.from({ length: 6 }, () => solid(cheese, disc(0.13, 0.09, 0, 0, 0, 28).rotateX(-Math.PI / 2))),
      Array.from({ length: 6 }, () => solid(stuff("#f5f3ee", 0.4), new CylinderGeometry(0.065, 0.07, 0.24, 24).translate(0, 0.07, 0), new CylinderGeometry(0.034, 0.05, 0.07, 20).translate(0, 0.22, 0))),
      Array.from({ length: 6 }, () => solid(stuff("#f0dc92", 0.6), box(0.24, 0.09, 0.12))),
    ];
    goods.flat().forEach((thing) => root.add(thing));
    const slip = solid(paper, box(0.5, 0.004, 0.66));
    slip.position.set(2.05, 0.075, 0.66);
    slip.rotation.y = -0.2;
    root.add(slip);
    move = (_delta, { view, count }) => goods.forEach((set, kind) => set.forEach((thing, index) => {
      thing.visible = index < (kind === view % 3 ? Math.min(6, count) : 1);
      thing.scale.setScalar(1.45);
      thing.position.set(-1.9 + kind * 1.35 + (index % 3) * 0.4 - 0.2, 0.13, 0.4 + Math.floor(index / 3) * 0.42);
    }));
  } else if (work.prop === "stock") {
    // The last one on its stand; when it goes, the stand stays.
    const phone = solid(stuff("#3e4147", 0.25, 0.6), box(0.42, 0.86, 0.04, 0, 0.43, 0));
    phone.add(solid(stuff("#0b0d14", 0.08, 0.1, { emissive: "#36508c", glow: 0.7 }), box(0.39, 0.82, 0.004, 0, 0.43, 0.022)));
    phone.scale.setScalar(0.8);
    root.add(solid(wood, box(0.8, 0.14, 0.6, 1.72, 0.12, 0.58)), phone);
    move = (delta, { moved }) => {
      phone.position.set(ease(phone.position.x, moved ? 2.75 : 1.72, delta, 3, calm), 0.2, 0.62);
      phone.rotation.x = -0.12;
      phone.visible = phone.position.x < 2.6;
    };
  } else {
    // InkVision: a sheet with the drawing, and the machine at rest beside it.
    root.add(solid(paper, box(1.1, 0.006, 0.7, -0.5, 0.066, 0.58, 0, 0.12)), solid(stuff("#22242a", 0.3, 0.7), new CylinderGeometry(0.035, 0.05, 0.4, 20).rotateZ(1.25).translate(0.85, 0.14, 0.62), new CylinderGeometry(0.012, 0.012, 0.18, 10).rotateZ(1.25).translate(0.58, 0.05, 0.62)), ...["#141312", "#6b1d1d", "#1f3c52"].map((tone, i) => solid(stuff(tone, 0.4), new CylinderGeometry(0.045, 0.045, 0.09, 20).translate(1.35 + i * 0.16, 0.105, 0.5))));
  }
  return {
    root,
    update: (delta, { sim }, time) => move(delta, sim, time),
    dispose: () => letGo(root),
  };
}
