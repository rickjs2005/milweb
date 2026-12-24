import { BOARD, EXAMPLE } from "@/data/stage-words";
import type { Localized } from "@/data/portfolio";
import { stageOf, type StageStep } from "@/data/stage";
import { body, fit, heading, INK, label, track, wrap, type Fonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";
import type { Sim } from "@/store/show";

/** What a simulation shows on the panel: drawn here, from its state and nothing else. */
export const BOARD_SIZE = { width: 1280, height: 720 } as const;
type Ctx = CanvasRenderingContext2D;
export interface BoardAsk {
  readonly sim: Sim;
  readonly locale: Locale;
  readonly fonts: Fonts;
}

function card(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, line?: string, r = 18): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}
function small(ctx: Ctx, fonts: Fonts, text: string, x: number, y: number, color: string = INK.ash, size = 24): void {
  ctx.fillStyle = color;
  ctx.font = label(size, fonts);
  track(ctx, 2);
  ctx.fillText(text, x, y);
  track(ctx, 0);
}
function said(ctx: Ctx, fonts: Fonts, text: string, x: number, y: number, width: number, size: number, color: string, lines = 3, weight = 500): number {
  ctx.fillStyle = color;
  ctx.font = body(size, fonts, weight);
  const rows = wrap(ctx, text, width, lines);
  rows.forEach((row, index) => ctx.fillText(row, x, y + index * size * 1.28));
  return y + rows.length * size * 1.28;
}
function ground(ctx: Ctx, fonts: Fonts, example: string, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, BOARD_SIZE.width, BOARD_SIZE.height);
  ctx.font = label(22, fonts);
  const wide = ctx.measureText(example.toUpperCase()).width + 36;
  card(ctx, BOARD_SIZE.width - wide - 48, 36, wide, 42, INK.signal, undefined, 21);
  small(ctx, fonts, example.toUpperCase(), BOARD_SIZE.width - wide - 32, 65, INK.ink, 22);
}

type Board = (ctx: Ctx, ask: BoardAsk) => void;
const say = (text: Localized, locale: Locale): string => text[locale];

const millead: Board = (ctx, { sim, locale, fonts }) => {
  const w = BOARD.millead;
  ground(ctx, fonts, say(EXAMPLE, locale), "#12161a");
  small(ctx, fonts, "MILLEAD", 48, 66, INK.paper, 28);
  const at = sim.moved ? 1 : 0;
  w.columns.forEach((column, index) => {
    const x = 48 + index * 390;
    card(ctx, x, 110, 366, 562, index === at ? "#1d2429" : "#171c20", index === at ? "#3b474f" : undefined);
    small(ctx, fonts, say(column, locale).toUpperCase(), x + 26, 158, index === at ? INK.paper : INK.smoke);
    // The others in each column: shapes, and nobody's name.
    [0, 1].forEach((row) => card(ctx, x + 24, 346 + row * 118, 318, 96, "#20272c", undefined, 12));
    [0, 1].forEach((row) => { card(ctx, x + 46, 372 + row * 118, 150 + row * 40, 14, "#333d44", undefined, 7); card(ctx, x + 46, 400 + row * 118, 96, 10, "#2a333a", undefined, 5); });
  });
  const x = 48 + at * 390 + 24;
  card(ctx, x, 186, 318, 138, INK.paper, INK.signal, 12);
  ctx.fillStyle = INK.ink;
  fit(ctx, say(w.card, locale), 274, 32, 20, (size) => heading(size, fonts));
  ctx.fillText(say(w.card, locale), x + 22, 240);
  small(ctx, fonts, say(w.note, locale), x + 22, 288, INK.graphite, 21);
  card(ctx, 852, 110, 380, 562, "#171c20");
  small(ctx, fonts, say(w.next, locale).toUpperCase(), 880, 158, INK.signal);
  const y = said(ctx, fonts, say(w.tasks[at]!, locale), 880, 226, 326, 38, INK.paper, 5, 600);
  said(ctx, fonts, say(w.why[at]!, locale), 880, y + 26, 326, 26, INK.ash, 3);
};

const agro: Board = (ctx, { sim, locale, fonts }) => {
  const w = BOARD.agro;
  ground(ctx, fonts, say(EXAMPLE, locale), "#14180f");
  ctx.fillStyle = INK.paper;
  fit(ctx, say(w.order, locale), 620, 58, 30, (size) => heading(size, fonts));
  ctx.fillText(say(w.order, locale), 48, 92);
  small(ctx, fonts, say(w.item, locale), 48, 136, INK.ash, 25);
  w.screens.forEach((screen, index) => {
    const x = 48 + index * 400;
    const on = index === sim.view;
    card(ctx, x, 176, 376, 496, on ? "#f1ede2" : "#1f2518", on ? undefined : "#2c3423");
    small(ctx, fonts, say(screen, locale).toUpperCase(), x + 26, 226, on ? INK.graphite : INK.smoke, 21);
    ctx.fillStyle = on ? INK.ink : INK.ash;
    ctx.font = heading(54, fonts);
    ctx.fillText("A01", x + 26, 302);
    w.fields[index]!.forEach((field, row) => {
      const y = 340 + row * 158;
      const value = say((sim.moved ? w.after : w.before)[index]![row]!, locale);
      const changed = sim.moved && value !== say(w.before[index]![row]!, locale);
      card(ctx, x + 20, y, 336, 138, on ? (changed ? "#ffe2d2" : "#e4dfd2") : "#262d1e", changed ? INK.signal : undefined, 12);
      small(ctx, fonts, say(field, locale), x + 42, y + 44, on ? INK.graphite : INK.smoke, 21);
      ctx.fillStyle = on ? INK.ink : INK.ash;
      fit(ctx, value, 292, 38, 22, (size) => body(size, fonts, 700));
      ctx.fillText(value, x + 42, y + 100);
    });
  });
};

const ecoa: Board = (ctx, { sim, locale, fonts }) => {
  const w = BOARD.ecoa;
  ground(ctx, fonts, say(EXAMPLE, locale), "#101014");
  small(ctx, fonts, "ECOA", 48, 66, INK.paper, 28);
  const message = say(w.messages[sim.count % w.messages.length]!, locale);
  w.sides.forEach((side, index) => {
    const x = 48 + index * 400;
    const on = index === sim.view;
    card(ctx, x, 110, 384, 562, on ? "#1c1c23" : "#15151a", on ? "#4a4a58" : undefined);
    small(ctx, fonts, say(side, locale).toUpperCase(), x + 26, 164, on ? INK.paper : INK.smoke);
    const seen = index !== 1 || sim.moved;
    if (!seen) {
      said(ctx, fonts, say(w.empty, locale), x + 26, 330, 330, 32, INK.smoke, 2);
      return;
    }
    card(ctx, x + 20, 204, 344, 300, on ? "#f3efe6" : "#26262e", undefined, 14);
    said(ctx, fonts, message, x + 44, 266, 300, 35, on ? INK.ink : INK.ash, 5, 600);
    // What only the writer's screen has: whether it is out yet, and how long it is.
    if (index === 0) {
      small(ctx, fonts, say(sim.moved ? w.published : w.preview, locale), x + 26, 562, sim.moved ? "#8fd19e" : INK.signal, 21);
      small(ctx, fonts, `${message.length} ${say(w.count, locale)}`, x + 26, 610, INK.ash, 21);
    }
    // And only the reviewer's: that it waits, and the two things that can be done about it.
    if (index === 2) {
      small(ctx, fonts, say(w.review.state, locale), x + 26, 562, INK.signal, 21);
      w.review.acts.forEach((act, order_) => {
        card(ctx, x + 20 + order_ * 176, 590, 168, 58, "rgba(0,0,0,0)", on ? INK.ash : "#3a3a44", 29);
        ctx.textAlign = "center";
        small(ctx, fonts, say(act, locale), x + 104 + order_ * 176, 627, on ? INK.paper : INK.smoke, 21);
        ctx.textAlign = "left";
      });
    }
  });
};

/** Kavita Drones: the model chosen, on the summary of the quote; nobody's name, and nothing to send. */
const quote: Board = (ctx, { sim, locale, fonts }) => {
  const w = BOARD.quote;
  ground(ctx, fonts, say(EXAMPLE, locale), "#1f4442");
  small(ctx, fonts, say(w.summary, locale).toUpperCase(), 48, 66, "#9fd6cd", 26);
  card(ctx, 48, 112, 1184, 560, "#f4f8f7", undefined, 10);
  ctx.fillStyle = "#13302f";
  ctx.font = heading(56, fonts);
  ctx.fillText(say(w.title, locale), 96, 206);
  card(ctx, 96, 262, 1088, 186, "#ffffff", "#2f9c8f", 12);
  // The machine, as a sign: a body and its arms.
  ctx.strokeStyle = "#13302f";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  for (const [dx, dy] of [[-58, -34], [58, -34], [-58, 34], [58, 34]] as const) {
    ctx.beginPath();
    ctx.moveTo(208, 355);
    ctx.lineTo(208 + dx, 355 + dy);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(208 + dx, 355 + dy, 30, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  card(ctx, 180, 330, 56, 50, "#13302f", undefined, 12);
  ctx.fillStyle = "#13302f";
  fit(ctx, w.models[sim.view] ?? "", 780, 62, 34, (size) => heading(size, fonts));
  ctx.fillText(w.models[sim.view] ?? "", 330, 378);
  small(ctx, fonts, say(w.items, locale), 96, 512, "#13302f", 27);
  card(ctx, 96, 546, 470, 74, "#2f9c8f", undefined, 37);
  ctx.textAlign = "center";
  small(ctx, fonts, say(w.next, locale), 331, 592, "#ffffff", 24);
  ctx.textAlign = "left";
  small(ctx, fonts, say(w.end, locale), 620, 592, "#466461", 23);
};

/** Mabrouk Zanzibar: the stops marked on the map, one under the other on a sheet of paper. */
const trip: Board = (ctx, { sim, locale, fonts }) => {
  const w = BOARD.trip;
  ground(ctx, fonts, say(EXAMPLE, locale), "#12332f");
  card(ctx, 250, 60, 780, 612, "#f4efe3", undefined, 6);
  ctx.fillStyle = "#12332f";
  fit(ctx, say(w.title, locale), 560, 52, 34, (size) => heading(size, fonts));
  ctx.fillText(say(w.title, locale), 306, 158);
  const stops = placesOnTrip(sim);
  if (stops.length === 0) said(ctx, fonts, say(w.empty, locale), 306, 270, 660, 36, "#5a6a63", 3);
  stops.forEach((place, index) => {
    const y = 218 + index * 118;
    card(ctx, 306, y, 668, 100, "#ffffff", undefined, 8);
    card(ctx, 326, y + 22, 56, 56, INK.signal, undefined, 28);
    ctx.textAlign = "center";
    ctx.fillStyle = INK.ink;
    ctx.font = heading(30, fonts);
    ctx.fillText(String(index + 1), 354, y + 61);
    ctx.textAlign = "left";
    ctx.fillStyle = "#12332f";
    fit(ctx, say(place.label, locale), 520, 44, 26, (size) => heading(size, fonts));
    ctx.fillText(say(place.label, locale), 412, y + 66);
  });
  small(ctx, fonts, say(w.end, locale), 306, 640, "#5a6a63", 22);
};

/** The places of the itinerary: the ones marked, in the page's order (`sim.count` keeps one mark for each). */
export const TRIP = ["stone-town", "ilha", "costa"] as const;
export const markOf = (id: string): number => (TRIP.includes(id as (typeof TRIP)[number]) ? 1 << TRIP.indexOf(id as (typeof TRIP)[number]) : 0);
export const placesOnTrip = (sim: Sim): readonly StageStep[] => (stageOf("mabrouk-zanzibar")?.steps ?? []).filter((step) => (markOf(step.id) & sim.count) !== 0);

/** What is ordered, as the shop's text says it: a line a person can read. */
export const orderLine = (sim: Sim, locale: Locale): string => `${sim.count} x ${say(BOARD.order.products[sim.view % BOARD.order.products.length]!, locale)}`;

const order: Board = (ctx, { sim, locale, fonts }) => {
  const w = BOARD.order;
  ground(ctx, fonts, say(EXAMPLE, locale), "#e9e2d2");
  w.products.forEach((product, index) => {
    const y = 112 + index * 188;
    const on = index === sim.view % w.products.length;
    card(ctx, 48, y, 520, 168, on ? "#fffdf7" : "#ded6c4", on ? INK.signal : undefined);
    // The thing itself, as a sign: a wheel of cheese, a bottle, a stick of butter.
    ctx.fillStyle = on ? "#e8c66b" : "#cdbf98";
    ctx.beginPath();
    if (index === 0) { ctx.moveTo(84, y + 128); ctx.lineTo(192, y + 128); ctx.lineTo(192, y + 74); ctx.closePath(); }
    else if (index === 1) ctx.roundRect(116, y + 36, 46, 98, 12);
    else ctx.roundRect(84, y + 66, 112, 52, 8);
    ctx.fill();
    said(ctx, fonts, say(product, locale), 224, y + 78, 320, 32, on ? INK.ink : INK.graphite, 2, 600);
  });
  // The slip: what the shop's message says.
  card(ctx, 640, 112, 592, 544, "#fffef9", undefined, 6);
  small(ctx, fonts, say(w.title, locale).toUpperCase(), 684, 178, INK.graphite);
  said(ctx, fonts, say(w.greeting, locale), 684, 252, 510, 34, INK.ink, 2);
  said(ctx, fonts, orderLine(sim, locale), 684, 338, 510, 46, INK.ink, 3, 700);
  ctx.strokeStyle = "#cfc6b2";
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(684, 546);
  ctx.lineTo(1190, 546);
  ctx.stroke();
  ctx.setLineDash([]);
  small(ctx, fonts, say(w.end, locale), 684, 604, INK.graphite, 21);
};

const stock: Board = (ctx, { sim, locale, fonts }) => {
  const w = BOARD.stock;
  const left = sim.moved ? 0 : 1;
  ground(ctx, fonts, say(EXAMPLE, locale), "#eceae6");
  card(ctx, 48, 100, 640, 572, "#ffffff");
  small(ctx, fonts, say(w.window, locale).toUpperCase(), 84, 154, INK.graphite);
  ctx.globalAlpha = left ? 1 : 0.35;
  card(ctx, 104, 196, 190, 392, "#2a2a30", undefined, 34);
  card(ctx, 116, 208, 166, 368, "#4b5a86", undefined, 26);
  ctx.globalAlpha = 1;
  const y = said(ctx, fonts, say(w.phone, locale), 340, 258, 310, 40, INK.ink, 3, 700);
  small(ctx, fonts, say(left ? w.last : w.gone, locale), 340, y + 18, left ? "#a34a12" : INK.graphite, 25);
  card(ctx, 340, 478, 312, 84, left ? INK.ink : "#ffffff", left ? undefined : INK.ink, 42);
  ctx.textAlign = "center";
  ctx.fillStyle = left ? INK.paper : INK.ink;
  const button = say(left ? w.buy : w.wait, locale);
  fit(ctx, button, 268, 30, 18, (size) => body(size, fonts, 700));
  ctx.fillText(button, 496, 530);
  ctx.textAlign = "left";
  card(ctx, 716, 100, 516, 572, "#1c1d21");
  small(ctx, fonts, say(w.office, locale).toUpperCase(), 752, 154, INK.ash);
  said(ctx, fonts, say(w.phone, locale), 752, 230, 440, 32, INK.paper, 2, 600);
  ctx.fillStyle = left ? INK.paper : INK.signal;
  ctx.font = heading(230, fonts);
  ctx.fillText(String(left), 746, 500);
  small(ctx, fonts, say(w.left, locale), 752, 566, INK.ash, 28);
};

/** A drawing for a forearm: a branch, in line. The same strokes on paper and on the arm. */
function drawing(ctx: Ctx, x: number, y: number, k: number, ink: string, width: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-170, 26);
  ctx.bezierCurveTo(-80, -30, 60, 44, 176, -26);
  ctx.stroke();
  for (let index = 0; index < 9; index += 1) {
    const t = index / 8;
    const px = -160 + t * 320;
    const py = 18 - Math.sin(t * Math.PI * 1.6) * 16;
    const side = index % 2 ? 1 : -1;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(side * (0.9 - t * 0.3));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(26, -20, 58, 0);
    ctx.quadraticCurveTo(26, 20, 0, 0);
    ctx.moveTo(4, 0);
    ctx.lineTo(50, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
/** An arm, drawn: no photograph, nobody's. */
function arm(ctx: Ctx, w: number, h: number): void {
  const skin = ctx.createLinearGradient(0, h * 0.24, 0, h * 0.8);
  skin.addColorStop(0, "#d9a57e");
  skin.addColorStop(0.45, "#c88e66");
  skin.addColorStop(1, "#8d5a3c");
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.24);
  ctx.bezierCurveTo(w * 0.3, h * 0.2, w * 0.52, h * 0.3, w * 0.78, h * 0.37);
  ctx.bezierCurveTo(w * 0.84, h * 0.34, w * 0.92, h * 0.33, w, h * 0.36);
  ctx.lineTo(w, h * 0.7);
  ctx.bezierCurveTo(w * 0.92, h * 0.7, w * 0.84, h * 0.68, w * 0.78, h * 0.65);
  ctx.bezierCurveTo(w * 0.52, h * 0.76, w * 0.3, h * 0.86, 0, h * 0.84);
  ctx.closePath();
  ctx.fill();
}
/** InkVision's two pictures: the paper, and the arm. */
export const ink = (applied: boolean): Board => (ctx, { sim, locale, fonts }) => {
  const { width: w, height: h } = BOARD_SIZE;
  const words = BOARD.ink;
  ground(ctx, fonts, say(EXAMPLE, locale), applied ? "#1c1f24" : "#e8dfcc");
  if (applied) {
    arm(ctx, w, h);
    ctx.globalAlpha = 0.84;
    drawing(ctx, w * 0.42, h * 0.53, 1.65, "#1d2a35", 4.6);
    ctx.globalAlpha = 1;
  } else {
    card(ctx, w * 0.12, 116, w * 0.62, 500, "#fbf7ec", undefined, 4);
    drawing(ctx, w * 0.42, h * 0.53, 1.65, "#141312", 4.6);
  }
  small(ctx, fonts, say(words.sheets[applied ? 1 : 0]!, locale).toUpperCase(), applied ? w - 420 : 48, applied ? 660 : 66, applied ? INK.paper : INK.graphite);
  if (applied) small(ctx, fonts, say(sim.moved ? words.approved : words.waiting, locale), 48, 66, sim.moved ? "#8fd19e" : INK.paper);
};

export const BOARDS: Readonly<Record<string, readonly Board[]>> = {
  millead: [millead],
  "ecommerce-do-agro": [agro],
  ecoa: [ecoa],
  "rjs-laticinios": [order],
  "loja-iphone": [stock],
  inkvision: [ink(false), ink(true)],
  "kavita-drones": [quote],
  "mabrouk-zanzibar": [trip],
};
