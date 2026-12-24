import type { InteractionKind } from "@/game/interaction/interactables";
import type { Gaze } from "@/game/staff/brain";
import type { Crew } from "@/game/staff/crew";
import { filmClock } from "@/game/world/floors/film";
import { useCrew } from "@/store/crew";
import { MEDIA, SET_DOOR, type PlanPoint } from "./plan";
import { walkLink } from "./link";

/**
 * Who speaks on the media floor, and when (Rick's brief of 22 Dec 2026, "Direção dos personagens"): it
 * watches what the visitor does and says so to the store of the conversation (store/crew.ts), and sends
 * the two people of the floor where their part has them. The visitor's own doing goes first, then a film
 * playing, then a lead they accepted, and an invitation last; nobody speaks over a film; and a line has
 * its time and is gone.
 */

/** How long a line stays with nobody answering it (seconds). */
export const LINGER = { invite: 17, called: 22, way: 24, strip: 9, ended: 13, after: 15 } as const;
/** The scene handed over: Lara's line, then Andre's hand on the desk, then the big screen (seconds). */
export const HANDOFF = { line: 2.6, reach: 0.95 } as const;
/** How long each of the two framings is up while they take turns (seconds). */
export const TURNS = 2.6;
/** On the way to the set: how long Lara waits at its door (seconds), and how much further off than they were the visitor has to go for her to let it be (metres). */
const LEAD = { wait: 45, away: 3.5 } as const;

/** Where the camera is while the screen is looked at: Andre turns to it to say his line (views.ts, resultView). */
const CAMERA: Gaze = { x: 8.6, y: 1.7, z: -6.4 };

export interface ConductSenses {
  /** The visitor's feet, or null while nobody is about (a ride, another floor). */
  readonly at: PlanPoint | null;
  readonly speed: number;
  readonly panel: InteractionKind | null;
  readonly film: string | null;
  readonly paused: boolean;
  readonly exploring: boolean;
  readonly onStrip: boolean;
  /** Lara can be seen from where the visitor looks, near enough to be spoken to by. */
  readonly inSight: boolean;
}

export class StudioConduct {
  private clock = 0;
  /** The line on now, by its number, and since when. */
  private turn = -1;
  private since = 0;
  /** The part of the scene under way, and since when. */
  private part = "";
  private partSince = 0;
  private stoodFor = 0;
  private here = 0;
  /** They know what the strip does: they have used it. */
  private knowsStrip = false;
  private told = false;
  private lead: { since: number; far: number; nextHand: number } | null = null;
  private landed = false;

  /** One frame. `staff` is the floor's two people, or null while they are not there. */
  tick(delta: number, senses: ConductSenses, staff: Crew | null): void {
    const crew = useCrew.getState();
    if (!senses.at) {
      this.here = 0;
      this.lead = null;
      this.part = "";
      return;
    }
    const dt = Math.min(delta, 0.1);
    this.clock += dt;
    this.here += dt;
    this.stoodFor = senses.speed < 0.45 ? this.stoodFor + dt : 0;
    if (senses.exploring || walkLink.source === "bar" || walkLink.source === "feet") this.knowsStrip = true;

    // Found something to do by themselves: there is no invitation to make.
    if (!crew.met && (senses.exploring || senses.film)) crew.settleIn();
    if (crew.pick && senses.exploring) crew.drop();
    staff?.hush(crew.take !== null || crew.cue !== null || senses.exploring || senses.film !== null || senses.panel === "guide");

    this.keepLine(senses);
    this.direct(staff);
    this.guide(senses, staff);
    this.listen();
  }

  /** A line has its time; what the visitor does ends one sooner; and what they do may be worth one. */
  private keepLine(senses: ConductSenses): void {
    const crew = useCrew.getState();
    const { cue } = crew;
    if (crew.turn !== this.turn) {
      this.turn = crew.turn;
      this.since = this.clock;
    }
    if (cue) {
      const over = this.clock - this.since > LINGER[cue.id];
      // Walking the strip needs no telling how; and a film playing is not spoken over.
      // Come to Andre's desk, it is him they came for.
      const elsewhere = (cue.id === "invite" || cue.id === "called") && crew.near?.who === "andre";
      const moot = elsewhere || (senses.film !== null && !senses.paused) || (cue.id === "strip" ? senses.exploring || !senses.onStrip : senses.exploring);
      if (over || moot) crew.dismiss();
    }
    if (crew.quiet || senses.panel || senses.film || senses.exploring || crew.take) return;
    // Stopped on the strip, once: it goes before an invitation still on screen, which was for before.
    if (senses.onStrip && this.stoodFor > 0.45 && !this.knowsStrip && !this.told && cue?.id !== "way") {
      this.told = true;
      crew.settleIn();
      crew.say({ id: "strip", who: "lara" });
      return;
    }
    if (!crew.met && !cue && this.here > 1.5 && senses.inSight && crew.near?.who !== "andre") {
      crew.settleIn();
      crew.say({ id: "invite", who: "lara" });
    }
  }

  /** The scene: who is where, whose line it is, and when the picture goes up. */
  private direct(staff: Crew | null): void {
    const crew = useCrew.getState();
    const { take } = crew;
    const part = take ? `${take.stage}:${take.speaking}` : "";
    if (part !== this.part) {
      const before = this.part;
      this.part = part;
      this.partSince = this.clock;
      const [lara, andre] = [staff?.specialist, staff?.director];
      if (!take) {
        lara?.unheed();
        andre?.unheed();
      } else if (take.stage === "frame") {
        // Behind the camera, for as long as it is being framed: she walks there, out of the picture.
        lara?.unheed();
        andre?.unheed();
        lara?.send("set", 240);
      } else if (take.stage === "handoff" && take.speaking === "lara" && andre && lara) {
        lara.heed({ x: andre.where.x, y: 1.25, z: andre.where.z }, HANDOFF.line + 2);
        lara.act();
        andre.heed({ x: lara.where.x, y: 1.5, z: lara.where.z }, HANDOFF.line);
      } else if (take.stage === "handoff") {
        andre?.unheed();
        andre?.act();
      } else if (take.stage === "result" && before.startsWith("handoff")) {
        lara?.unheed();
        andre?.heed(CAMERA, 4.5);
      } else if (take.stage === "compare" && take.stills === "ready") {
        const screen = MEDIA.bigScreen!;
        andre?.heed({ x: -14.4, y: screen.centre, z: screen.z }, 6);
      }
      return;
    }
    if (!take) return;
    const passed = this.clock - this.partSince;
    // Got out of the visitor's way on her way there, she sets out again.
    if (take.stage === "frame" && staff && staff.specialist.state === "working" && !staff.specialist.isAt("set")) staff.specialist.send("set", 240);
    // Her line is over before his part begins, and the screen waits for his hand — and for the pictures.
    if (take.stage === "handoff" && take.speaking === "lara" && passed > HANDOFF.line && take.stills === "ready") crew.passOn();
    else if (take.stage === "handoff" && take.speaking === "andre" && passed > HANDOFF.reach) crew.arrive();
    else if (take.stage === "compare" && !take.held && passed > TURNS) {
      this.partSince = this.clock;
      crew.flip();
    }
  }

  /** On the way to the set: she goes to its door, along the side, and looks back until they come — or do not. */
  private guide(senses: ConductSenses, staff: Crew | null): void {
    const crew = useCrew.getState();
    if (!crew.guiding || crew.take) {
      if (this.lead) staff?.specialist.unheed();
      this.lead = null;
      return;
    }
    const lara = staff?.specialist ?? null;
    const far = Math.hypot(senses.at!.x - SET_DOOR.x, senses.at!.z - (SET_DOOR.z0 + SET_DOOR.z1) / 2);
    if (!this.lead) {
      this.lead = { since: this.clock, far, nextHand: this.clock + 0.3 };
      lara?.send("door", LEAD.wait);
    }
    const lead = this.lead;
    lead.far = Math.min(lead.far, far);
    if (this.clock - lead.since > LEAD.wait || far > lead.far + LEAD.away || senses.exploring) {
      crew.stopGuiding();
      return;
    }
    if (lara?.isAt("door")) {
      lara.heed(null, 0.5);
      if (this.clock >= lead.nextHand) {
        lara.act();
        lead.nextHand = this.clock + 5;
      }
    }
  }

  /** The same seconds of a film, without its sound and then with it: when one ends the other begins, and then it is back where it was held. */
  private listen(): void {
    const crew = useCrew.getState();
    const { test } = crew;
    if (!test) {
      this.landed = false;
      return;
    }
    // Between asking the film to go somewhere and its being there, its clock says nothing of this stretch.
    if (filmClock.seek !== null) {
      this.landed = false;
      return;
    }
    if (!this.landed) {
      this.landed = filmClock.time >= test.from - 0.4 && filmClock.time < test.to - 0.4;
      return;
    }
    if (filmClock.time < test.to) return;
    this.landed = false;
    if (test.phase === "without") crew.passTest();
    else crew.endTest();
  }
}
