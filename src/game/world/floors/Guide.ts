import {
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  Color,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  type Vector3,
} from "three";
import type { GuideDefinition, StaffRank } from "@/data/characters";
import type { CharacterModel } from "@/game/characters/assets";
import { CharacterAvatar, HEAD_REACH } from "@/game/characters/CharacterAvatar";
import { dress } from "@/game/characters/props";
import type { SeatFit } from "@/game/characters/seat";
import { shortestAngle } from "@/game/player/motor";
import type { StaffBrain } from "@/game/staff/brain";
import type { Noticing } from "@/game/world/lobby/Greeter";
import { body, heading, INK, label, paintedTexture, track, type Fonts } from "@/game/world/text";

/**
 * The people who work on the guide floors, as they are seen (15 Dec 2026, given a mind of their
 * own on 16 Dec). Rick found the floors empty — "está faltando funcionários em cada andar" — chose
 * agents of AI over people, and gave each a name, a post and a look: Sofia on the Projects floor,
 * Andre on the media floor, Leon in the Lab, Maya in the sketch room (data/characters.ts, GUIDES),
 * and then a specialist under each of them (SPECIALISTS). With a plate over the head: what they
 * are (an agent of AI), the name, the post. The director stands on a ring of light that comes up
 * when the visitor has their attention.
 *
 * What they do — where they go, when they sit, what they look at, when the hands move — is decided
 * by their mind (game/staff/brain.ts); this only shows it. Spoken to, they talk while their panel
 * is open (interface/play/GuidePanel.tsx).
 */

/** How the director by the lifts notices somebody, in metres: a step out of the lift, not in the cabin. */
export const GUIDE_NOTICING: Noticing = { notice: 16, attend: 9, greet: 4.6, forget: 60 };

/** The ring of light the director stands on (metres), and how bright it is at rest and with somebody near. */
export const GUIDE_PAD = { inner: 0.44, outer: 0.5, rest: 0.9, near: 2.4 } as const;

/** The plate over the head: its size in metres, how far over the head, and the painting's pixels per metre. */
export const GUIDE_PLATE = { width: 1.05, height: 0.36, over: 0.2, pixels: 520 } as const;

/** How near the camera a plate starts to go, and is gone (metres): talking, the camera stands further off than both. */
const PLATE_CLEAR = { whole: 2.25, gone: 1.7 } as const;

/**
 * A plate kept small where it would cover the room's work (the atelier, Rick's brief of 21 Dec 2026):
 * this much of its size and its light far off, at most `most` of its size and all its light from `near` metres in, past `far` the least.
 */
const PLATE_SMALL = { size: 0.5, light: 0.55, near: 3.0, far: 7, most: 0.8 } as const;

/** The same for the figure itself, from the camera to its head: nearer still. */
const FIGURE_CLEAR = { whole: 2.6, gone: 1.9 } as const;

/** Further from the camera than this (metres), a figure's pose is worked out every other frame. */
const FAR = 18;

/** The words on the plate: what it is, its name, its post. */
export interface GuideWords {
  readonly kind: string;
  readonly name: string;
  readonly role: string;
}

/** Paints the plate: what it is over its name, its post under it, in the interface's colours. */
export function guidePlate(words: GuideWords, fonts: Fonts): CanvasTexture {
  const px = (metres: number) => Math.round(metres * GUIDE_PLATE.pixels);
  return paintedTexture(px(GUIDE_PLATE.width), px(GUIDE_PLATE.height), (ctx, w, h) => {
    ctx.fillStyle = "rgba(22, 21, 20, 0.84)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = INK.signal;
    ctx.fillRect(0, 0, w, Math.max(3, Math.round(h * 0.03)));
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = label(Math.round(h * 0.14), fonts);
    track(ctx, Math.round(h * 0.03));
    ctx.fillStyle = INK.signal;
    ctx.fillText(words.kind.toUpperCase(), w / 2, h * 0.22);
    ctx.font = heading(Math.round(h * 0.27), fonts);
    track(ctx, 0);
    ctx.fillStyle = INK.paper;
    ctx.fillText(words.name.toUpperCase(), w / 2, h * 0.52, w * 0.92);
    ctx.font = body(Math.round(h * 0.15), fonts, 500);
    ctx.fillStyle = INK.ash;
    ctx.fillText(words.role, w / 2, h * 0.8, w * 0.92);
  });
}

/** The soft light inside the ring: brightest at its middle, gone at its edge. */
function padPicture(): CanvasTexture {
  return paintedTexture(128, 128, (ctx, w, h) => {
    const glow = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    glow.addColorStop(0, "rgba(255,255,255,0.55)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  });
}

export class StaffFigure {
  readonly root = new Group();
  private readonly avatar: CharacterAvatar;
  private readonly pad: { ring: Mesh<RingGeometry, MeshBasicMaterial>; pool: Mesh<CircleGeometry, MeshBasicMaterial> } | null;
  private readonly plate: Sprite;
  /** How far the plate is put away for a picture of something else, 0 to 1. */
  private unnamed = 0;
  /** Whether the plate is kept small far off, and full only near (setCompact). */
  private compact = false;
  private onlyNear = false;
  private readonly signal = new Color(INK.signal);
  /** Whether their skeleton could be taught to sit (on the seat their places have). */
  readonly canSit: boolean;
  private lit = 0;
  private standing = 1;
  private held = 0;
  private odd = false;

  constructor(
    model: CharacterModel,
    readonly definition: GuideDefinition,
    readonly rank: StaffRank,
    private readonly floorY: number,
    words: GuideWords,
    fonts: Fonts,
    seat: SeatFit | null,
  ) {
    this.root.name = `Staff:${definition.id}`;
    this.avatar = new CharacterAvatar(model, definition);
    // What they hold and wear is fitted to them standing in their idle, facing +z.
    this.avatar.setState("idle", true);
    this.avatar.update(0, 0);
    const missing = dress(this.avatar, definition.props);
    if (missing.length > 0) console.warn(`[hq] ${definition.name} has no bone for: ${missing.join(", ")}`);
    this.canSit = seat !== null && this.avatar.learnToSit(seat);
    this.root.add(this.avatar.root);

    if (rank === "director") {
      const ring = new Mesh(
        new RingGeometry(GUIDE_PAD.inner, GUIDE_PAD.outer, 64),
        new MeshBasicMaterial({ color: this.signal.clone().multiplyScalar(GUIDE_PAD.rest), toneMapped: false, transparent: true, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.006;
      ring.name = "Guide:ring";
      const pool = new Mesh(
        new CircleGeometry(GUIDE_PAD.inner, 48),
        new MeshBasicMaterial({ map: padPicture(), color: this.signal, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false }),
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.004;
      pool.name = "Guide:pool";
      this.root.add(ring, pool);
      this.pad = { ring, pool };
    } else this.pad = null;

    this.plate = new Sprite(new SpriteMaterial({ map: guidePlate(words, fonts), transparent: true, depthWrite: false, toneMapped: false }));
    this.plate.scale.set(GUIDE_PLATE.width, GUIDE_PLATE.height, 1);
    this.plate.position.y = definition.height + GUIDE_PLATE.over;
    // Over the words on the walls behind them, whatever their distance: it is read from anywhere.
    this.plate.renderOrder = 5;
    this.plate.name = "Guide:plate";
    this.root.add(this.plate);
  }

  /**
   * Keeps the plate small and dim far off, and whole only near (a floor whose work it would cover) — or, `onlyNear`,
   * not there at all until somebody comes near enough to speak to them (the exhibition of the Projects floor).
   */
  setCompact(on: boolean, onlyNear = false): void {
    this.compact = on;
    this.onlyNear = onlyNear;
    if (!on) this.plate.scale.set(GUIDE_PLATE.width, GUIDE_PLATE.height, 1);
  }

  /** The gesture being made, or null: tests and tools read it. */
  get gesturing(): string | null {
    return this.avatar.gesturing;
  }

  /**
   * One frame: shows what their mind has them doing. `eye` is where the camera is, or null;
   * `unnamed`, whether the picture is of something else (the Lab's core, a black hole being made at its pit)
   * and the plate over the head would be a label across it: it fades out, and comes back after.
   */
  update(delta: number, mind: StaffBrain, eye: Vector3 | null, unnamed = false): void {
    this.unnamed += ((unnamed ? 1 : 0) - this.unnamed) * Math.min(1, delta * 5);
    const { x, z } = mind.where;
    this.root.position.set(x, this.floorY, z);
    const facing = mind.heading;
    this.avatar.setHeading(facing);

    const seat = MathUtils.smootherstep(mind.seat, 0, 1);
    this.avatar.setSeat(seat);
    this.plate.position.y = this.definition.height * (1 - 0.27 * seat) + GUIDE_PLATE.over;
    // A plate is read from across a room: next to the camera it would be a wall of letters, so it goes.
    if (eye) {
      const near = Math.hypot(eye.x - x, eye.y - (this.floorY + this.plate.position.y), eye.z - z);
      // Kept small where it would cover the room's work: whole only as the camera comes near.
      const close = this.compact ? 1 - MathUtils.smoothstep(near, PLATE_SMALL.near, PLATE_SMALL.far) : 1;
      const size = this.compact ? PLATE_SMALL.size + (PLATE_SMALL.most - PLATE_SMALL.size) * close : 1;
      this.plate.scale.set(GUIDE_PLATE.width * size, GUIDE_PLATE.height * size, 1);
      const light = this.onlyNear ? close : this.compact ? PLATE_SMALL.light + (1 - PLATE_SMALL.light) * close : 1;
      this.plate.material.opacity = MathUtils.smoothstep(near, PLATE_CLEAR.gone, PLATE_CLEAR.whole) * (1 - this.unnamed) * light;
      this.plate.visible = this.plate.material.opacity > 0.01;
      // And somebody the camera has backed into goes out of its way, as the visitor's own figure does.
      const head = Math.hypot(eye.x - x, eye.y - (this.floorY + this.definition.height * 0.92), eye.z - z);
      this.avatar.setOpacity(Math.round(MathUtils.smoothstep(head, FIGURE_CLEAR.gone, FIGURE_CLEAR.whole) * 50) / 50);
    }

    // The eyes: on what the mind looks at, from where the head is; the neck does what it can.
    const gaze = mind.looking;
    if (gaze) {
      const dx = gaze.x - x;
      const dz = gaze.z - z;
      const across = Math.hypot(dx, dz);
      const yaw = MathUtils.clamp(shortestAngle(facing, Math.atan2(dx, dz)), -HEAD_REACH.yaw, HEAD_REACH.yaw);
      const pitch = Math.atan2(mind.eyes - gaze.y, Math.max(across, 0.4));
      this.avatar.setLook(across < 0.05 ? 0 : yaw, pitch);
    } else this.avatar.setLook(0, 0);

    const gesture = mind.takeGesture();
    if (gesture && mind.speed === 0) this.avatar.gesture(gesture);

    const moving = mind.speed > 0.05;
    this.avatar.setState(moving ? "walk" : "idle");

    // The director's ring: lit with the visitor's attention, and only under somebody standing still.
    if (this.pad) {
      const attention = mind.engaged || mind.state === "greeting" ? 1 : 0;
      this.lit = MathUtils.damp(this.lit, attention, 3, delta);
      this.standing = MathUtils.damp(this.standing, moving || seat > 0.05 ? 0 : 1, 4, delta);
      this.pad.ring.material.color.copy(this.signal).multiplyScalar(GUIDE_PAD.rest + (GUIDE_PAD.near - GUIDE_PAD.rest) * this.lit);
      this.pad.ring.material.opacity = this.standing;
      this.pad.pool.material.opacity = this.standing;
      this.pad.ring.visible = this.pad.pool.visible = this.standing > 0.02;
    }

    // Far from the camera, the pose is worked out every other frame, with the time of both.
    this.held += delta;
    const far = eye !== null && Math.hypot(eye.x - x, eye.z - z) > FAR;
    this.odd = !this.odd;
    if (far && this.odd && !moving) return;
    this.avatar.update(this.held, mind.speed);
    this.held = 0;
  }

  /** Frees what they are made of (not their file: the floor frees it). The floor removes `root`. */
  dispose(): void {
    this.avatar.dispose();
    if (this.pad) {
      this.pad.ring.geometry.dispose();
      this.pad.ring.material.dispose();
      this.pad.pool.geometry.dispose();
      this.pad.pool.material.map?.dispose();
      this.pad.pool.material.dispose();
    }
    this.plate.material.map?.dispose();
    this.plate.material.dispose();
    this.root.clear();
  }
}
