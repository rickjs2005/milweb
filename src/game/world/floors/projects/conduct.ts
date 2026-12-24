import type { StaffBrain, Gaze } from "@/game/staff/brain";
import type { Crew } from "@/game/staff/crew";
import type { InteractionKind } from "@/game/interaction/interactables";
import { floorById } from "@/game/world/places";
import { useCrew } from "@/store/crew";
import { GESTURE_OF } from "./reply";
import { isQuietWork, useShow, type LeadTo, type LineId, type Turn } from "@/store/show";

/**
 * The two people of the exhibition, as bodies (22 Dec 2026; 23 Dec, Rick's brief "Projetos 03"): where Sofia and
 * Caio stand, whom they look at and when they lift a hand, for what the store says is going on (store/show.ts,
 * `turn`). It decides two things of its own — when a hello and its question are due, and that somebody asked over
 * has arrived — and for the rest it follows: whatever the visitor does goes before any line, they walk and are
 * never put anywhere, and nobody speaks to whoever asked to go about alone.
 *
 * Distances are in the visitor's own height (H, about 1.7 m), as the brief has them, tried on the floor.
 */
const H = 1.7;
export const TIMING = {
  /** Sofia sees whoever comes out of the lifts, by either door (7.6 m from her, at the farther one), and waves: once a visit, and never at somebody running past. */
  notice: 4.8 * H,
  passing: 3.4,
  /** Her question, to whoever stands still a while, or stops by her. */
  still: 1.3,
  near: 1.6 * H,
  focus: 0.6,
  /** ... and how long it stays, walked on from or not. */
  linger: 18,
  gone: 2 * H,
  /** The lit way is given up after this long, or this much further off than it began. */
  way: 45,
  astray: 3.2,
  /** Caio has this long to be there; after it he speaks on his way. */
  called: 5,
} as const;

export interface ShowSenses {
  readonly at: { readonly x: number; readonly z: number } | null;
  readonly speed: number;
  readonly panel: InteractionKind | null;
  /** Sofia can be seen from where the visitor looks. */
  readonly inSight: boolean;
  /** What is about to be shown has its pictures up. */
  readonly ready: boolean;
}

const SHOW = floorById("projects").show!;
/** Where each lit way ends (metres): near enough to it is there. */
const ENDS: Readonly<Record<LeadTo, { readonly x: number; readonly z: number; readonly reach: number }>> = {
  stage: { ...SHOW.stand, reach: 1.6 },
  bench: { ...SHOW.bench.stand, reach: 1.3 },
  board: { ...SHOW.board.stand, reach: 1.1 },
};
const WORK: Gaze = { x: SHOW.panel.x, y: SHOW.panel.centre, z: SHOW.panel.z };
const TABLE: Gaze = { x: (SHOW.bench.x0 + SHOW.bench.x1) / 2, y: 1.0, z: SHOW.bench.z0 + 0.5 };
const screen = (slug: string): Gaze => ({ x: TABLE.x + (slug === "kavita-drones" ? -1.05 : 1.05), y: 2.05, z: SHOW.bench.z0 - 0.3 });

export class ShowConduct {
  private clock = 0;
  private here = 0;
  private waved = false;
  private showing = 0;
  private hinted = 0;
  private stood = 0;
  private beside = 0;
  private cue: string | null = null;
  private since = 0;
  private from = 0;
  private lead: LeadTo | null = null;
  private far = 0;
  private turn = -1;
  private line: LineId | null = null;
  private asked = 0;
  private stepped = false;

  tick(delta: number, senses: ShowSenses, staff: Crew | null): void {
    if (!senses.at) {
      this.here = this.stood = this.beside = 0;
      return;
    }
    const dt = Math.min(delta, 0.1);
    this.clock += dt;
    this.here += dt;
    const { at } = senses;
    const { quiet } = useCrew.getState();
    const sofia = staff?.director ?? null;
    const toSofia = sofia ? Math.hypot(at.x - sofia.where.x, at.z - sofia.where.z) : Infinity;

    // By the lifts, or at the stage already: what is offered at the foot of the screen goes by it.
    const hall = at.x > 7.5 && Math.hypot(at.x - SHOW.stand.x, at.z - SHOW.stand.z) > 4.2;
    if (hall !== useShow.getState().hall) useShow.setState({ hall });

    if (sofia) this.greet(senses, sofia, toSofia, quiet);
    this.question(dt, senses, toSofia, quiet);
    this.way(at);

    const show = useShow.getState();
    const staged = senses.panel === "exhibit" || senses.panel === "dossier";
    const benched = senses.panel === "inspect";
    const paired = senses.panel === "duet";
    staff?.hush(show.cue !== null || staged || benched || paired);
    if (!staff) return;
    const { turn } = show;
    if (turn.id !== this.turn) {
      this.turn = turn.id;
      this.asked = this.clock;
      this.stepped = false;
      this.line = null;
    }
    if (staged) this.atStage(staff, turn, show.slug, senses.ready);
    else if (paired) this.atBench(staff, turn, senses.ready);
    else this.home(staff, benched);
    this.speak(staff, turn);
  }

  /** The hello: seen from the lifts, a wave; then her eyes and an open hand go to the work, and she is done. */
  private greet(senses: ShowSenses, sofia: StaffBrain, away: number, quiet: boolean): void {
    if (!this.waved && !senses.panel && this.here > 0.9 && senses.inSight && away < TIMING.notice) {
      this.waved = true;
      const wave = !quiet && senses.speed < TIMING.passing;
      sofia.hello(wave);
      if (wave) {
        sofia.heed(null, 2.2);
        this.showing = this.clock + 2.3;
      }
    }
    if (this.showing > 0 && this.clock > this.showing) {
      this.showing = 0;
      if (senses.panel || quiet) return;
      // Her hand and the line on the floor say the same thing, for as long.
      sofia.heed(WORK, 2.4);
      sofia.act();
      this.hinted = this.clock + 4;
      useShow.setState({ hint: "stage" });
    }
    if (this.hinted > 0 && (this.clock > this.hinted || senses.panel || quiet)) {
      this.hinted = 0;
      if (useShow.getState().hint === "stage") useShow.setState({ hint: null });
    }
  }

  /** Her one question: to whoever has stopped, in the hall or by her. It holds nobody, and goes when they do. */
  private question(dt: number, senses: ShowSenses, away: number, quiet: boolean): void {
    const show = useShow.getState();
    const id = show.cue?.id ?? null;
    if (id !== this.cue) {
      this.cue = id;
      this.since = this.clock;
      this.from = away;
    }
    this.stood = senses.speed < 0.4 ? this.stood + dt : 0;
    this.beside = away < TIMING.near && senses.speed < 1.2 ? this.beside + dt : 0;
    if (show.cue && show.cue.id !== "way") {
      const left = away > Math.max(TIMING.gone, this.from + 1.4);
      if (senses.panel || left || this.clock - this.since > TIMING.linger) show.say(null);
      return;
    }
    if (show.met || quiet || show.cue || senses.panel || this.here < 1.4 || !senses.inSight) return;
    if (this.stood < TIMING.still && this.beside < TIMING.focus) return;
    useShow.setState({ met: true });
    show.say({ id: "welcome", who: "sofia" });
  }

  /** The lit way: out when they are there, and when they are plainly going somewhere else. */
  private way(at: { readonly x: number; readonly z: number }): void {
    const show = useShow.getState();
    const to = show.lead?.to ?? null;
    if (!to) {
      this.lead = null;
      return;
    }
    const end = ENDS[to];
    const far = Math.hypot(at.x - end.x, at.z - end.z);
    if (to !== this.lead) {
      this.lead = to;
      this.far = far;
      this.since = this.clock;
    }
    if (far < end.reach) show.reachLead();
    else if (far > this.far + TIMING.astray || this.clock - this.since > TIMING.way) show.dropLead();
  }

  /** A work open on the stage: Sofia by it, or Caio when he is asked; and neither, where it is meant to be seen alone. */
  private atStage(staff: Crew, turn: Turn, slug: string, ready: boolean): void {
    const { director: sofia, specialist: caio } = staff;
    if (turn.voice === "caio" && turn.phase === "demo") {
      // She looks at him and shows him in, and takes half a step aside; he is on his way already.
      this.keep(caio, "demo", 90);
      this.handOver(sofia, caio, "aside");
      if (turn.passage === "caio" && ready && (caio.isAt("demo") || this.clock - this.asked > TIMING.called)) useShow.getState().arrive(turn.id);
      return;
    }
    this.release(caio);
    if (isQuietWork(slug)) this.keep(sofia, "aside", 40);
    else this.back(sofia, caio);
  }

  /** The two pages on the bench: each at their end of it. */
  private atBench(staff: Crew, turn: Turn, ready: boolean): void {
    const { director: sofia, specialist: caio } = staff;
    this.keep(caio, "duet-right", 90);
    if (turn.voice === "caio" && turn.phase === "demo") {
      this.handOver(sofia, caio, "duet-aside");
      if (turn.passage === "caio" && ready && (caio.isAt("duet-right") || this.clock - this.asked > TIMING.called)) useShow.getState().arrive(turn.id);
    } else this.keep(sofia, "duet-left", 90);
  }

  /** Nothing of theirs is open: each back to their own place, and to their day. */
  private home(staff: Crew, benched: boolean): void {
    const { director: sofia, specialist: caio } = staff;
    if (["demo", "duet-right"].includes(caio.spot?.id ?? "")) this.release(caio);
    else if (benched && caio.spot?.id !== "bench") caio.send("bench", 120, true);
    if (["aside", "duet-left", "duet-aside"].includes(sofia.spot?.id ?? "")) this.back(sofia, caio);
    else if (benched && sofia.spot?.id !== "post" && sofia.state === "working") sofia.send("post", 60);
  }

  /** Caio is done: to his bench, at once. */
  private release(caio: StaffBrain): void {
    if (caio.spot?.id === "demo" || caio.spot?.id === "duet-right") this.keep(caio, "bench", 40);
  }
  /** And Sofia to her place by the work, once he is off it. */
  private back(sofia: StaffBrain, caio: StaffBrain): void {
    const { x, z } = floorById("projects").guide!;
    if (Math.hypot(caio.where.x - x, caio.where.z - z) > 1.6) this.keep(sofia, "post", 40);
  }

  private handOver(sofia: StaffBrain, caio: StaffBrain, to: string): void {
    const waited = this.clock - this.asked;
    if (waited < 0.8 && !this.stepped) {
      this.stepped = true;
      sofia.heed({ x: caio.where.x, y: caio.eyes, z: caio.where.z }, 0.9);
      sofia.act();
    } else if (waited >= 0.8) this.keep(sofia, to, 90);
  }

  /** At one of the floor's places, or on their way to it. */
  private keep(who: StaffBrain, place: string, seconds: number): void {
    if (who.spot?.id === place) return;
    who.unheed();
    who.send(place, seconds, true);
  }

  /** The body of a line, once, as it is said: and only by somebody who is standing there to say it. */
  private speak(staff: Crew, turn: Turn): void {
    if (turn.line === this.line) return;
    const who = turn.voice === "sofia" ? staff.director : turn.voice === "caio" ? staff.specialist : null;
    if (!who || !turn.line) {
      this.line = turn.line;
      return;
    }
    // Still on their way: it waits for them, unless something else is said by then.
    if (who.speed > 0 || (who.spot && !who.isAt(who.spot.id))) return;
    this.line = turn.line;
    // They have spoken to each other: no hello is due after that.
    who.hello(false);
    // A hand towards what is spoken of, or a look at it (reply.ts, GESTURE_OF).
    const gesture = GESTURE_OF[turn.line];
    if (gesture === "neutro") return;
    const points = gesture.startsWith("indicar");
    const onBench = who.spot?.id.startsWith("duet") || who.spot?.id === "bench";
    who.heed(turn.line === "chosen" || turn.line === "phone" ? (onBench ? screen(turn.about) : WORK) : onBench ? TABLE : WORK, points ? 2.2 : 3.4);
    if (points) who.act();
  }
}
