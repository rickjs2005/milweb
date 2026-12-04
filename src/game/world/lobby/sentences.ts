import { Group, type Mesh, type MeshBasicMaterial, type PlaneGeometry } from "three";
import { HQ, type Vec3 } from "@/game/world/layout";
import { body, disposeWallText, INK, label, paintedTexture, track, wallText, wrap, type Fonts } from "@/game/world/text";
import type { MemorialWords } from "./Memorial";

/**
 * The sentences on the lobby's walls besides the memorial's, in the order they were said. With
 * the memorial's (1995) they are one line of thought across seventy-five years: a machine may
 * come to think (1950), programming teaches one to think (1995), what machines learned changes
 * every industry (2017), and the work goes to whoever uses it (2025). Each is real, and its
 * panel says where it comes from.
 */
export const SENTENCES = ["turing", "ng", "huang"] as const;
export type SentenceId = (typeof SENTENCES)[number];

export const isSentenceId = (value: unknown): value is SentenceId => (SENTENCES as readonly unknown[]).includes(value);

export interface SentencePlace {
  /** Centre of the field the words are set in. */
  readonly centre: Vec3;
  /** The field, in metres. */
  readonly width: number;
  readonly height: number;
  /** Rotation about the upright of a plane that faces the plaza (+z). */
  readonly turn: number;
  /** What it is written on: pale words on dark stone, or dark words on pale stone. */
  readonly on: "dark" | "pale";
  /** Where one stands to read it, and how near that is near enough. */
  readonly stand: Vec3;
  readonly reach: number;
}

/** Off the wall by a hair, as every painted word is. */
const PROUD = 0.012;

/**
 * Two on the back wall, either side of the panel with the monogram, dark on the pale stone; one
 * on the band of dark stone over the lifts, facing the memorial across the room.
 */
export const SENTENCE_PLACES: Readonly<Record<SentenceId, SentencePlace>> = (() => {
  const { podium, reception, lobbyMark, lifts } = HQ;
  const H = podium.height;
  // The stretch of back wall between the panel and a side wall, with a margin at both ends.
  const wallCentre = (reception.halfWidth + lobbyMark.halfWidth) / 2;
  const wallWidth = reception.halfWidth - lobbyMark.halfWidth - 1.8;
  const back = reception.backZ + PROUD;
  const bandZ = (lifts.cladNearZ + lifts.cladFarZ) / 2;
  const standBack = reception.backZ + 3.1;
  return {
    turing: { centre: [-wallCentre, H + 4.05, back], width: wallWidth, height: 3, turn: 0, on: "pale", stand: [-wallCentre, H, standBack], reach: 2.4 },
    ng: { centre: [wallCentre, H + 4.05, back], width: wallWidth, height: 3, turn: 0, on: "pale", stand: [wallCentre, H, standBack], reach: 2.4 },
    huang: {
      // Over the doors, their line of light and the strip that says where the cabin is.
      centre: [lifts.wallX - 0.09 - PROUD, reception.liftCladTop - 1.1, bandZ],
      width: 9,
      height: 1.7,
      turn: -Math.PI / 2,
      on: "dark",
      stand: [lifts.wallX - 3.6, H, bandZ],
      reach: 2.2,
    },
  };
})();

const PIXELS_PER_METRE = 200;
/**
 * The size the words are tried at first — larger on the long band over the lifts, which is read
 * from across the room — and the smallest they are let go down to (pixels).
 */
const TYPE = { most: 66, mostOnBand: 84, least: 44 };

function paint(words: MemorialWords, fonts: Fonts, place: SentencePlace) {
  const width = Math.round(place.width * PIXELS_PER_METRE);
  const height = Math.round(place.height * PIXELS_PER_METRE);
  const ink = place.on === "dark" ? { text: INK.paper, minor: INK.ash } : { text: INK.ink, minor: INK.graphite };
  // A long, low field (the band over the lifts) takes two lines beside its mark; a tall one
  // takes four under it.
  const low = place.height < 2;
  const lines = low ? 2 : 4;

  return paintedTexture(width, height, (ctx) => {
    const indent = low ? 96 : 0;
    // The largest size at which the sentence fits its lines: translations differ in length.
    let size = low ? TYPE.mostOnBand : TYPE.most;
    let set: string[] = [];
    for (; size >= TYPE.least; size -= 2) {
      ctx.font = body(size, fonts, 500);
      track(ctx, -1);
      set = wrap(ctx, words.quote, width - indent - 16);
      if (set.length <= lines) break;
    }
    if (set.length > lines) set = wrap(ctx, words.quote, width - indent - 16, lines);

    // The opening mark, in the one colour.
    ctx.fillStyle = INK.signal;
    ctx.font = body(190, fonts, 800);
    track(ctx, 0);
    ctx.fillText("“", -8, 156);

    ctx.fillStyle = ink.text;
    ctx.font = body(size, fonts, 500);
    track(ctx, -1);
    let y = low ? size + 8 : 232;
    for (const line of set) {
      ctx.fillText(line, indent, y);
      y += Math.round(size * 1.3);
    }

    ctx.fillStyle = INK.signal;
    ctx.fillRect(indent, height - 96, 96, 3);
    ctx.font = label(34, fonts);
    track(ctx, 8);
    ctx.fillText(words.author.toUpperCase(), indent, height - 48);
    ctx.fillStyle = ink.minor;
    ctx.font = label(24, fonts);
    track(ctx, 3);
    ctx.fillText(words.source.toUpperCase(), indent, height - 12);
  });
}

type WallText = Mesh<PlaneGeometry, MeshBasicMaterial>;

/**
 * The three sentences as words on the walls: painted at run time, like every word in the
 * building, so they are in the visitor's language. What was actually said is in each one's
 * panel (see MemorialPanel).
 */
export function createSentences(words: Readonly<Record<SentenceId, MemorialWords>>, fonts: Fonts): Group {
  const group = new Group();
  group.name = "Sentences";
  for (const id of SENTENCES) {
    const place = SENTENCE_PLACES[id];
    const mesh = wallText(paint(words[id], fonts, place), place.width, place.height);
    mesh.name = `Sentence:${id}`;
    mesh.position.set(...place.centre);
    mesh.rotation.y = place.turn;
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  return group;
}

export function disposeSentences(group: Group): void {
  for (const child of group.children) disposeWallText(child as WallText);
  group.clear();
}
